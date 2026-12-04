import React, { useEffect, useState, useCallback } from 'react';
import { searchLoot, getSessions } from '../api';

export default function Network() {
  const [hosts, setHosts] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [filterSession, setFilterSession] = useState('');
  const [filterPort, setFilterPort] = useState('');
  const [filterService, setFilterService] = useState('');

  const fetchData = useCallback(async () => {
    try {
      const [lootData, sessData] = await Promise.all([
        searchLoot({ category: 'network' }),
        getSessions(),
      ]);

      const rawLoot = lootData?.items ?? (Array.isArray(lootData) ? lootData : []);
      setSessions(sessData?.sessions ?? (Array.isArray(sessData) ? sessData : []));

      // Parse loot items into host entries
      const hostMap = {};
      for (const item of rawLoot) {
        const data = typeof item.data === 'string' ? tryParse(item.data) : item.data;
        if (!data) continue;

        const ip = data.ip || data.host || data.address || 'unknown';
        if (!hostMap[ip]) {
          hostMap[ip] = {
            ip,
            ports: new Set(),
            services: new Set(),
            session_ids: new Set(),
          };
        }

        if (data.port) hostMap[ip].ports.add(data.port);
        if (data.ports && Array.isArray(data.ports)) {
          data.ports.forEach((p) => hostMap[ip].ports.add(p));
        }
        if (data.service) hostMap[ip].services.add(data.service);
        if (data.services && Array.isArray(data.services)) {
          data.services.forEach((s) => hostMap[ip].services.add(s));
        }
        if (item.session_id) hostMap[ip].session_ids.add(item.session_id);
      }

      const parsed = Object.values(hostMap).map((h) => ({
        ip: h.ip,
        ports: [...h.ports].sort((a, b) => a - b),
        services: [...h.services],
        session_ids: [...h.session_ids],
      }));

      setHosts(parsed);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  function tryParse(str) {
    try { return JSON.parse(str); } catch { return null; }
  }

  // Apply filters
  const filtered = hosts.filter((h) => {
    if (filterSession && !h.session_ids.some((s) => s.includes(filterSession))) return false;
    if (filterPort && !h.ports.some((p) => String(p) === filterPort)) return false;
    if (filterService && !h.services.some((s) => s.toLowerCase().includes(filterService.toLowerCase()))) return false;
    return true;
  });

  const inputClass =
    'px-3 py-1.5 bg-neutral-900 border border-gray-700 rounded-md text-gray-200 text-sm focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500/30';

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center h-64">
        <span className="text-gray-500">Loading network data...</span>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-gray-200">Network Map</h2>
        <p className="text-gray-500 text-sm mt-1">
          Discovered hosts and services from network reconnaissance
        </p>
      </div>

      {error && (
        <div className="bg-red-900/30 border border-red-800 rounded-lg px-4 py-2 text-red-400 text-sm">
          {error}
          <button onClick={() => setError(null)} className="ml-3 text-red-500 hover:text-red-300">&times;</button>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide">Hosts Discovered</p>
          <p className="text-3xl font-bold mt-1 font-mono text-cyan-400">{hosts.length}</p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide">Unique Ports</p>
          <p className="text-3xl font-bold mt-1 font-mono text-yellow-400">
            {new Set(hosts.flatMap((h) => h.ports)).size}
          </p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide">Services Found</p>
          <p className="text-3xl font-bold mt-1 font-mono text-red-400">
            {new Set(hosts.flatMap((h) => h.services)).size}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
        <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide mb-3">Filters</h3>
        <div className="flex flex-wrap gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Session</label>
            <select
              value={filterSession}
              onChange={(e) => setFilterSession(e.target.value)}
              className={inputClass}
            >
              <option value="">All Sessions</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id.slice(0, 12)}... ({s.ip || 'unknown'})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Port</label>
            <input
              type="text"
              value={filterPort}
              onChange={(e) => setFilterPort(e.target.value)}
              className={inputClass}
              placeholder="e.g. 443"
              style={{ width: '120px' }}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Service</label>
            <input
              type="text"
              value={filterService}
              onChange={(e) => setFilterService(e.target.value)}
              className={inputClass}
              placeholder="e.g. http"
              style={{ width: '160px' }}
            />
          </div>
          {(filterSession || filterPort || filterService) && (
            <div className="flex items-end">
              <button
                onClick={() => { setFilterSession(''); setFilterPort(''); setFilterService(''); }}
                className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-400 text-xs rounded transition-colors"
              >
                Clear Filters
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Host Grid */}
      {filtered.length === 0 ? (
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-12 text-center">
          <p className="text-gray-500">No hosts discovered yet.</p>
          <p className="text-gray-600 text-sm mt-1">
            Network reconnaissance loot will populate the map automatically.
          </p>
        </div>
      ) : (
        <>
          {/* Table View */}
          <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-gray-500 text-xs uppercase tracking-wider">
                  <th className="text-left px-4 py-2">IP Address</th>
                  <th className="text-left px-4 py-2">Open Ports</th>
                  <th className="text-left px-4 py-2">Services</th>
                  <th className="text-left px-4 py-2">Discovered Via</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {filtered.map((host) => (
                  <tr key={host.ip} className="hover:bg-gray-800/50 transition-colors">
                    <td className="px-4 py-3 font-mono text-cyan-400 text-xs">{host.ip}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {host.ports.length > 0 ? host.ports.map((p) => (
                          <span key={p} className="px-1.5 py-0.5 bg-yellow-900/50 text-yellow-400 text-xs rounded font-mono">
                            {p}
                          </span>
                        )) : (
                          <span className="text-gray-600 text-xs">-</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {host.services.length > 0 ? host.services.map((s) => (
                          <span key={s} className="px-1.5 py-0.5 bg-blue-900/50 text-blue-400 text-xs rounded">
                            {s}
                          </span>
                        )) : (
                          <span className="text-gray-600 text-xs">-</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {host.session_ids.map((sid) => (
                          <span key={sid} className="text-xs text-gray-500 font-mono">
                            #{sid.slice(0, 8)}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Grid Visual */}
          <div>
            <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide mb-3">
              Host Overview
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
              {filtered.map((host) => (
                <div
                  key={host.ip}
                  className="bg-gray-900 border border-gray-800 rounded-lg p-3 hover:border-red-800 transition-colors"
                >
                  <div className="flex items-center gap-2 mb-2">
                    <span className="w-2 h-2 rounded-full bg-cyan-500" />
                    <span className="text-xs font-mono text-cyan-400 truncate">{host.ip}</span>
                  </div>
                  <div className="space-y-1">
                    {host.ports.length > 0 && (
                      <div className="text-xs text-gray-500">
                        <span className="text-gray-600">Ports: </span>
                        <span className="font-mono text-yellow-400">{host.ports.join(', ')}</span>
                      </div>
                    )}
                    {host.services.length > 0 && (
                      <div className="text-xs text-gray-500">
                        <span className="text-gray-600">Svc: </span>
                        <span className="text-blue-400">{host.services.join(', ')}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
