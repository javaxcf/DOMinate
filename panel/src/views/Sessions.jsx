import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSessions, removeSession, bulkRemoveSessions, downloadExport } from '../api';
import { timeAgo } from '../utils';
import realtime from '../ws/realtime';

const STATUS_COLORS = {
  active:   'bg-green-500',
  inactive: 'bg-yellow-500',
  dead:     'bg-red-500',
};

const VECTOR_COLORS = {
  xss:        'bg-orange-900/50 text-orange-400',
  phishing:   'bg-purple-900/50 text-purple-400',
  mitm:       'bg-red-900/50 text-red-400',
  injection:  'bg-blue-900/50 text-blue-400',
};

function truncateUA(ua, maxLen = 50) {
  if (!ua) return '-';
  return ua.length > maxLen ? ua.slice(0, maxLen) + '...' : ua;
}

export default function Sessions() {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState(new Set());
  const [bulkRemoving, setBulkRemoving] = useState(false);
  const navigate = useNavigate();

  const fetchSessions = useCallback(async () => {
    try {
      const data = await getSessions();
      const list = data?.sessions ?? (Array.isArray(data) ? data : []);
      setSessions(list);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
    const interval = setInterval(fetchSessions, 30000);
    const unsub = realtime.subscribe('*', (msg) => {
      const type = msg.type || msg.event;
      if (type === 'session_new' || type === 'session_update') {
        fetchSessions();
      }
    });
    return () => { clearInterval(interval); unsub(); };
  }, [fetchSessions]);

  const filtered = filter === 'all'
    ? sessions
    : sessions.filter((s) => s.status === filter);

  const allFilteredSelected = filtered.length > 0 && filtered.every((s) => selected.has(s.id));

  function toggleOne(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (allFilteredSelected) {
      setSelected((prev) => {
        const next = new Set(prev);
        filtered.forEach((s) => next.delete(s.id));
        return next;
      });
    } else {
      setSelected((prev) => {
        const next = new Set(prev);
        filtered.forEach((s) => next.add(s.id));
        return next;
      });
    }
  }

  async function handleBulkRemove() {
    if (selected.size === 0) return;
    setBulkRemoving(true);
    try {
      await bulkRemoveSessions(Array.from(selected));
      setSelected(new Set());
      await fetchSessions();
    } catch (err) {
      setError(`Bulk remove failed: ${err.message}`);
    } finally {
      setBulkRemoving(false);
    }
  }

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-gray-100">Sessions</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            {sessions.length} total, {sessions.filter(s => s.status === 'active').length} active
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => downloadExport('/api/v1/sessions/export', 'json')}
            className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-400 text-xs rounded transition-colors"
          >
            Export JSON
          </button>
          <button
            onClick={() => downloadExport('/api/v1/sessions/export', 'csv')}
            className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-400 text-xs rounded transition-colors"
          >
            Export CSV
          </button>
        </div>

        {/* Filter */}
        <div className="flex items-center gap-1 bg-gray-900 border border-gray-800 rounded-md p-0.5">
          {['all', 'active', 'inactive', 'dead'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors capitalize ${
                filter === f
                  ? 'bg-gray-700 text-gray-100'
                  : 'text-gray-500 hover:text-gray-300'
              }`}
            >
              {f}
            </button>
          ))}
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
            {selected.size} {selected.size === 1 ? 'session selected' : 'sessions selected'}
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
        <div className="text-center py-12 text-gray-500 text-sm">Loading sessions...</div>
      ) : filtered.length === 0 ? (
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-12 text-center text-gray-600 text-sm">
          {filter === 'all' ? 'No sessions. Waiting for hooks...' : `No ${filter} sessions.`}
        </div>
      ) : (
        <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800 text-gray-500 text-xs uppercase tracking-wider">
                <th className="px-3 py-3 w-10">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleAll}
                    className="accent-red-500 cursor-pointer"
                  />
                </th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-left px-4 py-3">IP</th>
                <th className="text-left px-4 py-3">User Agent</th>
                <th className="text-left px-4 py-3">Vector</th>
                <th className="text-left px-4 py-3">First Seen</th>
                <th className="text-left px-4 py-3">Last Seen</th>
                <th className="text-left px-4 py-3 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {filtered.map((session) => (
                <tr
                  key={session.id}
                  onClick={() => navigate(`/sessions/${session.id}`)}
                  className={`hover:bg-gray-800/50 cursor-pointer transition-colors ${
                    selected.has(session.id) ? 'bg-red-900/10' : ''
                  }`}
                >
                  <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selected.has(session.id)}
                      onChange={() => toggleOne(session.id)}
                      className="accent-red-500 cursor-pointer"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${STATUS_COLORS[session.status] || 'bg-gray-500'} ${session.status === 'active' ? 'status-active' : ''}`} />
                      <span className="text-xs text-gray-400 capitalize">{session.status}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-cyan-400 text-xs">{session.ip}</td>
                  <td className="px-4 py-3 text-gray-400 text-xs" title={session.user_agent}>
                    {truncateUA(session.user_agent)}
                  </td>
                  <td className="px-4 py-3">
                    {session.vector && (
                      <span className={`badge ${VECTOR_COLORS[session.vector] || 'bg-gray-800 text-gray-400'}`}>
                        {session.vector}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-500">{timeAgo(session.first_seen)}</td>
                  <td className="px-4 py-3 text-xs text-gray-500">{timeAgo(session.last_seen)}</td>
                  <td className="px-4 py-3">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm('Remove this session permanently?')) {
                          removeSession(session.id).then(fetchSessions).catch(() => {});
                        }
                      }}
                      className="text-gray-600 hover:text-red-400 transition-colors"
                      title="Remove session"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
