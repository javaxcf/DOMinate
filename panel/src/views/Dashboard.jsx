import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { getSessions, getLoot } from '../api';
import realtime from '../ws/realtime';
import SessionCard from '../components/SessionCard';
import LiveFeed from '../components/LiveFeed';

export default function Dashboard() {
  const [sessions, setSessions] = useState([]);
  const [loot, setLoot] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      const [sessData, lootData] = await Promise.all([
        getSessions(),
        getLoot({ limit: 20 }),
      ]);
      setSessions(sessData?.sessions ?? (Array.isArray(sessData) ? sessData : []));
      setLoot(lootData?.items ?? (Array.isArray(lootData) ? lootData : []));
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();

    // Poll every 30s as fallback
    const interval = setInterval(fetchData, 30000);

    // Live updates
    const unsub = realtime.subscribe('*', (msg) => {
      const type = msg.type || msg.event;
      if (type === 'session_new' || type === 'session_update') {
        fetchData();
      }
      if (type === 'loot_new') {
        fetchData();
      }
    });

    return () => { clearInterval(interval); unsub(); };
  }, [fetchData]);

  const activeSessions = sessions.filter((s) => s.status === 'active');
  const recentSessions = sessions.slice(0, 10);
  const recentLoot = loot.slice(0, 10);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <span className="text-gray-500 text-sm">Loading dashboard...</span>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-semibold text-gray-100">Dashboard</h2>
        <p className="text-sm text-gray-500 mt-0.5">Operational overview</p>
      </div>

      {error && (
        <div className="bg-red-900/30 border border-red-800 text-red-300 text-sm px-4 py-2 rounded-md">
          {error}
        </div>
      )}

      {/* Stats cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          label="Total Sessions"
          value={sessions.length}
          color="text-cyan-400"
        />
        <StatCard
          label="Active Sessions"
          value={activeSessions.length}
          color="text-red-400"
        />
        <StatCard
          label="Loot Items"
          value={loot.length}
          color="text-yellow-400"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent sessions */}
        <div className="lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide">
              Recent Sessions
            </h3>
            <Link to="/sessions" className="text-xs text-red-400 hover:text-red-300">
              View all
            </Link>
          </div>

          {recentSessions.length === 0 ? (
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-8 text-center text-gray-600 text-sm">
              No sessions yet. Waiting for hooks...
            </div>
          ) : (
            <div className="space-y-2">
              {recentSessions.map((session) => (
                <SessionCard key={session.id} session={session} />
              ))}
            </div>
          )}
        </div>

        {/* Live feed + recent loot */}
        <div className="space-y-6">
          <div>
            <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide mb-3">
              Live Feed
            </h3>
            <LiveFeed maxItems={15} />
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide">
                Recent Loot
              </h3>
              <Link to="/loot" className="text-xs text-red-400 hover:text-red-300">
                View all
              </Link>
            </div>

            {recentLoot.length === 0 ? (
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 text-center text-gray-600 text-sm">
                No loot captured yet.
              </div>
            ) : (
              <div className="bg-gray-900 border border-gray-800 rounded-lg divide-y divide-gray-800">
                {recentLoot.map((item, i) => (
                  <div key={item.id || i} className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="badge bg-yellow-900/50 text-yellow-400">
                        {item.category || 'misc'}
                      </span>
                      <span className="text-xs text-gray-500 font-mono">
                        {item.session_id ? `#${item.session_id.slice(0, 8)}` : ''}
                      </span>
                    </div>
                    <p className="text-xs text-gray-400 mt-1 font-mono truncate">
                      {typeof item.data === 'string'
                        ? item.data.slice(0, 80)
                        : JSON.stringify(item.data).slice(0, 80)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, color }) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
      <p className="text-xs text-gray-500 uppercase tracking-wide">{label}</p>
      <p className={`text-3xl font-bold mt-1 font-mono ${color}`}>{value}</p>
    </div>
  );
}
