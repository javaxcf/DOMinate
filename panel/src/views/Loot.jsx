import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { getLoot, searchLoot, downloadExport, clearLoot, bulkDeleteLoot } from '../api';
import { timeAgo } from '../utils';
import realtime from '../ws/realtime';

const CATEGORY_COLORS = {
  credential:  'bg-yellow-900/50 text-yellow-400',
  credentials: 'bg-yellow-900/50 text-yellow-400',
  cookies:     'bg-orange-900/50 text-orange-400',
  tokens:      'bg-red-900/50 text-red-400',
  forms:       'bg-blue-900/50 text-blue-400',
  keystrokes:  'bg-purple-900/50 text-purple-400',
  recon:       'bg-cyan-900/50 text-cyan-400',
  screenshots: 'bg-pink-900/50 text-pink-400',
  dom:         'bg-cyan-900/50 text-cyan-400',
  network:     'bg-green-900/50 text-green-400',
  uncategorized: 'bg-gray-800 text-gray-400',
};

export default function Loot() {
  const [loot, setLoot] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [expandedRow, setExpandedRow] = useState(null);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState(new Set());
  const [bulkRemoving, setBulkRemoving] = useState(false);
  const limit = 50;

  const fetchLoot = useCallback(async () => {
    try {
      let data;
      if (categoryFilter) {
        data = await searchLoot({ category: categoryFilter });
      } else {
        data = await getLoot({ limit, offset });
      }
      setLoot(data?.items ?? (Array.isArray(data) ? data : []));
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, offset]);

  useEffect(() => {
    fetchLoot();
    const unsub = realtime.subscribe('*', (msg) => {
      const type = msg.type || msg.event;
      if (type === 'loot_new') fetchLoot();
    });
    return () => unsub();
  }, [fetchLoot]);

  const categories = [...new Set(loot.map((l) => l.category).filter(Boolean))].sort();

  const allVisibleSelected = loot.length > 0 && loot.every((item) => selected.has(item.id));

  function toggleOne(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (allVisibleSelected) {
      setSelected((prev) => {
        const next = new Set(prev);
        loot.forEach((item) => next.delete(item.id));
        return next;
      });
    } else {
      setSelected((prev) => {
        const next = new Set(prev);
        loot.forEach((item) => next.add(item.id));
        return next;
      });
    }
  }

  async function handleBulkRemove() {
    if (selected.size === 0) return;
    setBulkRemoving(true);
    try {
      await bulkDeleteLoot(Array.from(selected));
      setSelected(new Set());
      setExpandedRow(null);
      await fetchLoot();
    } catch (err) {
      setError(`Bulk remove failed: ${err.message}`);
    } finally {
      setBulkRemoving(false);
    }
  }

  async function handleClearAll() {
    const target = categoryFilter || 'all loot';
    if (!confirm(`Clear ${target}? This cannot be undone.`)) return;
    try {
      await clearLoot(categoryFilter || undefined);
      setSelected(new Set());
      setExpandedRow(null);
      setLoot([]);
      setOffset(0);
    } catch (err) {
      setError(err.message);
    }
  }

  function keysToText(keys) {
    if (!Array.isArray(keys)) return '';
    const special = { Enter: '↵', Backspace: '⌫', Tab: '⇥', Escape: 'ESC',
      ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
      Shift: '', Control: '', Alt: '', Meta: '', CapsLock: '' };
    return keys.map(k => {
      const key = k.key || '';
      if (key in special) return special[key];
      if (key === '[PASTE]') return `[PASTE: ${(k.pasted || '').slice(0, 50)}]`;
      if (key.length === 1) return key;
      return `[${key}]`;
    }).join('');
  }

  function prettifyLoot(data) {
    if (!data || typeof data !== 'object') return null;
    const d = data.loot || data;
    if (d.type === 'keystrokes' && d.keys) {
      const text = keysToText(d.keys);
      return `Keystrokes (${d.count || d.keys.length}): "${text}"`;
    }
    if (d.type === 'form_submit' && d.fields) {
      const fields = Object.entries(d.fields)
        .map(([k, v]) => `${k}=${v.type === 'password' ? '****' : (v.value || '').slice(0, 60)}`)
        .join(', ');
      return `Form Submit: ${d.action || '?'}\n${fields}`;
    }
    if (d.type === 'clipboard' || d.type === 'copy' || d.type === 'paste' || d.type === 'cut') {
      return `Clipboard (${d.type}): "${(d.content || d.text || d.data || '').slice(0, 200)}"`;
    }
    return null;
  }

  function formatData(data) {
    if (!data) return '-';
    if (typeof data === 'string') return data;
    const pretty = prettifyLoot(data);
    if (pretty) return pretty + '\n\n--- Raw ---\n' + JSON.stringify(data, null, 2);
    return JSON.stringify(data, null, 2);
  }

  function truncateData(data, max = 80) {
    if (!data) return '-';
    if (typeof data === 'string') return data.length > max ? data.slice(0, max) + '...' : data;
    const pretty = prettifyLoot(data);
    if (pretty) {
      const firstLine = pretty.split('\n')[0];
      return firstLine.length > max ? firstLine.slice(0, max) + '...' : firstLine;
    }
    const str = JSON.stringify(data);
    return str.length > max ? str.slice(0, max) + '...' : str;
  }

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-gray-100">Loot</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            {loot.length} items{categoryFilter ? ` (filtered: ${categoryFilter})` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleClearAll}
            className="px-3 py-1.5 bg-red-900/60 hover:bg-red-800 text-red-300 text-xs rounded transition-colors"
          >
            Clear {categoryFilter || 'All'}
          </button>
          <button
            onClick={() => downloadExport('/api/v1/loot/export', 'json')}
            className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-400 text-xs rounded transition-colors"
          >
            Export JSON
          </button>
          <button
            onClick={() => downloadExport('/api/v1/loot/export', 'csv')}
            className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-400 text-xs rounded transition-colors"
          >
            Export CSV
          </button>

          {/* Category filter */}
          <select
            value={categoryFilter}
            onChange={(e) => { setCategoryFilter(e.target.value); setOffset(0); setSelected(new Set()); }}
            className="px-3 py-1.5 bg-gray-900 border border-gray-800 rounded-md text-gray-300
                       text-xs focus:outline-none focus:border-red-500 transition-colors"
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>

          {categoryFilter && (
            <button
              onClick={() => { setCategoryFilter(''); setSelected(new Set()); }}
              className="text-xs text-gray-500 hover:text-gray-300"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-red-900/30 border border-red-800 text-red-300 text-sm px-4 py-2 rounded-md">
          {error}
        </div>
      )}

      {selected.size > 0 && (
        <div className="flex items-center gap-3 bg-red-900/20 border border-red-800/50 rounded-lg px-4 py-2.5">
          <span className="text-sm text-red-300">
            {selected.size} {selected.size === 1 ? 'item selected' : 'items selected'}
          </span>
          <div className="flex-1" />
          <button
            onClick={() => setSelected(new Set())}
            className="px-3 py-1.5 text-xs text-gray-400 hover:text-gray-200 transition-colors"
          >
            Clear
          </button>
          <button
            onClick={handleBulkRemove}
            disabled={bulkRemoving}
            className="px-3 py-1.5 bg-red-600 hover:bg-red-500 disabled:bg-gray-700 disabled:text-gray-500
                       text-white text-xs font-medium rounded transition-colors"
          >
            {bulkRemoving ? 'Removing...' : 'Remove selected'}
          </button>
        </div>
      )}

      {loading ? (
        <div className="text-center py-12 text-gray-500 text-sm">Loading loot...</div>
      ) : loot.length === 0 ? (
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-12 text-center text-gray-600 text-sm">
          No loot captured yet.
        </div>
      ) : (
        <>
          <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-gray-500 text-xs uppercase tracking-wider">
                  <th className="px-3 py-3 w-10">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleAll}
                      className="accent-red-500 cursor-pointer"
                    />
                  </th>
                  <th className="text-left px-4 py-3">Session</th>
                  <th className="text-left px-4 py-3">Category</th>
                  <th className="text-left px-4 py-3">Source</th>
                  <th className="text-left px-4 py-3">Data</th>
                  <th className="text-left px-4 py-3">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {loot.map((item, i) => (
                  <React.Fragment key={item.id || i}>
                    <tr
                      onClick={() => setExpandedRow(expandedRow === i ? null : i)}
                      className={`hover:bg-gray-800/50 cursor-pointer transition-colors ${
                        selected.has(item.id) ? 'bg-red-900/10' : ''
                      }`}
                    >
                      <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selected.has(item.id)}
                          onChange={() => toggleOne(item.id)}
                          className="accent-red-500 cursor-pointer"
                        />
                      </td>
                      <td className="px-4 py-3">
                        {item.session_id ? (
                          <Link
                            to={`/sessions/${item.session_id}`}
                            className="font-mono text-xs text-cyan-400 hover:text-cyan-300"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {item.session_id.slice(0, 8)}
                          </Link>
                        ) : (
                          <span className="text-xs text-gray-600">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`badge ${CATEGORY_COLORS[item.category] || 'bg-gray-800 text-gray-400'}`}>
                          {item.category || 'misc'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-400 font-mono">
                        {item.source || '-'}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-400 font-mono truncate max-w-sm">
                        {truncateData(item.data)}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-500">
                        {timeAgo(item.timestamp || item.created_at)}
                      </td>
                    </tr>
                    {expandedRow === i && (
                      <tr>
                        <td colSpan={6} className="px-4 py-3 bg-neutral-900">
                          <pre className="code-block text-xs max-h-64 overflow-y-auto overflow-x-auto">
                            {formatData(item.data)}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {!categoryFilter && (
            <div className="flex items-center justify-between">
              <button
                onClick={() => setOffset(Math.max(0, offset - limit))}
                disabled={offset === 0}
                className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed
                           text-gray-300 text-xs rounded transition-colors"
              >
                Previous
              </button>
              <span className="text-xs text-gray-500">
                Showing {offset + 1} - {offset + loot.length}
              </span>
              <button
                onClick={() => setOffset(offset + limit)}
                disabled={loot.length < limit}
                className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed
                           text-gray-300 text-xs rounded transition-colors"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
