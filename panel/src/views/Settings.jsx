import React, { useEffect, useState, useCallback } from 'react';
import { getMe, getSessions, getLoot, getHooklets } from '../api';

export default function Settings() {
  const [me, setMe] = useState(null);
  const [stats, setStats] = useState({ sessions: 0, activeSessions: 0, loot: 0, hooklets: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      const [meData, sessData, lootData, hookletData] = await Promise.all([
        getMe().catch(() => null),
        getSessions().catch(() => []),
        getLoot().catch(() => []),
        getHooklets().catch(() => ({ hooklets: [] })),
      ]);

      setMe(meData);

      const sessions = sessData?.sessions ?? (Array.isArray(sessData) ? sessData : []);
      const loot = lootData?.items ?? (Array.isArray(lootData) ? lootData : []);
      const hooklets = hookletData.hooklets || [];

      setStats({
        sessions: sessions.length,
        activeSessions: sessions.filter((s) => s.status === 'active').length,
        loot: loot.length,
        hooklets: hooklets.length,
      });

      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center h-64">
        <span className="text-gray-500">Loading settings...</span>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-gray-200">Settings</h2>
        <p className="text-gray-500 text-sm mt-1">
          C2 configuration and system information
        </p>
      </div>

      {error && (
        <div className="bg-red-900/30 border border-red-800 rounded-lg px-4 py-2 text-red-400 text-sm">
          {error}
          <button onClick={() => setError(null)} className="ml-3 text-red-500 hover:text-red-300">&times;</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* C2 Configuration */}
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide">
            C2 Server Configuration
          </h3>
          <p className="text-xs text-gray-600">Read-only. Edit the server config file to change these values.</p>

          <div className="space-y-3">
            <ConfigField label="Host" value={window.location.hostname} />
            <ConfigField label="Port" value={window.location.port || (window.location.protocol === 'https:' ? '443' : '80')} />
            <ConfigField label="Protocol" value={window.location.protocol.replace(':', '')} />
            <ConfigField label="Modules Path" value="./modules/" />
            <ConfigField label="API Base" value={import.meta.env.VITE_API_BASE || '(same origin)'} />
          </div>
        </div>

        {/* Operator Info */}
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide">
            Operator Info
          </h3>

          {me ? (
            <div className="space-y-3">
              <ConfigField label="Username" value={me.username} />
              <ConfigField label="Role" value={me.role || 'operator'} />
              {me.created_at && (
                <ConfigField label="Created" value={new Date(me.created_at).toLocaleDateString()} />
              )}
              {me.last_login && (
                <ConfigField label="Last Login" value={new Date(me.last_login).toLocaleString()} />
              )}
            </div>
          ) : (
            <p className="text-sm text-gray-600">Unable to load operator info.</p>
          )}
        </div>

        {/* System Stats */}
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide">
            System Stats
          </h3>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-neutral-900 border border-gray-700 rounded-md p-3">
              <p className="text-xs text-gray-500">Total Sessions</p>
              <p className="text-2xl font-bold font-mono text-cyan-400 mt-1">{stats.sessions}</p>
            </div>
            <div className="bg-neutral-900 border border-gray-700 rounded-md p-3">
              <p className="text-xs text-gray-500">Active Sessions</p>
              <p className="text-2xl font-bold font-mono text-red-400 mt-1">{stats.activeSessions}</p>
            </div>
            <div className="bg-neutral-900 border border-gray-700 rounded-md p-3">
              <p className="text-xs text-gray-500">Total Loot</p>
              <p className="text-2xl font-bold font-mono text-yellow-400 mt-1">{stats.loot}</p>
            </div>
            <div className="bg-neutral-900 border border-gray-700 rounded-md p-3">
              <p className="text-xs text-gray-500">Hooklets</p>
              <p className="text-2xl font-bold font-mono text-green-400 mt-1">{stats.hooklets}</p>
            </div>
          </div>
        </div>

        {/* About */}
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide">
            About
          </h3>

          <div className="space-y-3">
            <ConfigField label="Framework" value="DOMinate" />
            <ConfigField label="Type" value="Browser Post-Exploitation Framework" />
            <ConfigField label="Panel Version" value="1.0.0" />
            <ConfigField label="Engine" value="Hooklet Engine + C2 Server" />
          </div>

          <div className="pt-3 border-t border-gray-800">
            <p className="text-xs text-gray-600">
              <span className="text-red-400 font-semibold">DOM</span>
              <span className="text-gray-400">inate</span>
              {' '} -- Browser post-exploitation framework with hooklet engine, C2 server, and operator panel.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}


function ConfigField({ label, value }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-gray-500">{label}</span>
      <span className="text-sm text-gray-200 font-mono bg-neutral-900 px-2 py-0.5 rounded border border-gray-700">
        {value}
      </span>
    </div>
  );
}
