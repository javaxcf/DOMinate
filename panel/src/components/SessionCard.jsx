import React from 'react';
import { Link } from 'react-router-dom';
import { timeAgo } from '../utils';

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

export default function SessionCard({ session }) {
  const status = session.status || 'unknown';
  const statusColor = STATUS_COLORS[status] || 'bg-gray-500';
  const vectorColor = VECTOR_COLORS[session.vector] || 'bg-gray-800 text-gray-400';
  const uaSnippet = session.user_agent
    ? session.user_agent.length > 60 ? session.user_agent.slice(0, 60) + '...' : session.user_agent
    : '-';

  return (
    <Link
      to={`/sessions/${session.id}`}
      className="block bg-gray-900 border border-gray-800 rounded-lg p-3 hover:border-gray-600 transition-colors"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          {/* Status dot */}
          <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${statusColor} ${status === 'active' ? 'status-active' : ''}`} />

          {/* IP */}
          <span className="font-mono text-sm text-cyan-400 flex-shrink-0">{session.ip}</span>

          {/* Vector badge */}
          {session.vector && (
            <span className={`badge flex-shrink-0 ${vectorColor}`}>
              {session.vector}
            </span>
          )}
        </div>

        {/* Time */}
        <span className="text-xs text-gray-500 flex-shrink-0 ml-3">
          {timeAgo(session.last_seen)}
        </span>
      </div>

      {/* UA snippet */}
      <p className="text-xs text-gray-500 mt-1.5 font-mono truncate">
        {uaSnippet}
      </p>
    </Link>
  );
}
