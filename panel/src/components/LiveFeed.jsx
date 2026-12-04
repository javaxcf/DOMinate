import React, { useEffect, useState, useRef } from 'react';
import realtime from '../ws/realtime';

const EVENT_CONFIG = {
  session_new:    { label: 'New Session',     color: 'text-red-400',  dot: 'bg-red-500' },
  session_update: { label: 'Session Update',  color: 'text-yellow-400', dot: 'bg-yellow-500' },
  task_complete:  { label: 'Task Complete',   color: 'text-cyan-400',   dot: 'bg-cyan-500' },
  loot_new:       { label: 'Loot Captured',   color: 'text-pink-400',   dot: 'bg-pink-500' },
};

function formatTime(date) {
  return date.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function summarize(eventType, data) {
  switch (eventType) {
    case 'session_new':
      return data.ip ? `Hooked: ${data.ip}` : 'New browser hooked';
    case 'session_update':
      return data.status ? `Status: ${data.status}` : 'Session updated';
    case 'task_complete':
      return data.module_name ? `${data.module_name} finished` : 'Task completed';
    case 'loot_new':
      return data.category ? `${data.category} captured` : 'New loot item';
    default:
      return eventType;
  }
}

export default function LiveFeed({ maxItems = 20 }) {
  const [events, setEvents] = useState([]);
  const containerRef = useRef(null);

  useEffect(() => {
    const unsub = realtime.onAny((eventType, data) => {
      // Skip internal events
      if (eventType.startsWith('_') || eventType === '*') return;

      const entry = {
        id: Date.now() + Math.random(),
        type: eventType,
        data,
        time: new Date(),
      };

      setEvents((prev) => [entry, ...prev].slice(0, maxItems));
    });

    return () => unsub();
  }, [maxItems]);

  return (
    <div
      ref={containerRef}
      className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden"
    >
      {events.length === 0 ? (
        <div className="p-6 text-center text-gray-600 text-xs">
          Listening for events...
        </div>
      ) : (
        <div className="divide-y divide-gray-800 max-h-80 overflow-y-auto">
          {events.map((evt) => {
            const config = EVENT_CONFIG[evt.type] || {
              label: evt.type,
              color: 'text-gray-400',
              dot: 'bg-gray-500',
            };

            return (
              <div key={evt.id} className="px-3 py-2 flex items-start gap-2">
                <span className={`w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0 ${config.dot}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-medium ${config.color}`}>
                      {config.label}
                    </span>
                    <span className="text-xs text-gray-600 font-mono flex-shrink-0">
                      {formatTime(evt.time)}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5 truncate">
                    {summarize(evt.type, evt.data)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
