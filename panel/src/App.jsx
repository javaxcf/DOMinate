import React, { useEffect, useState } from 'react';
import { Routes, Route, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { hasToken, logout, getUser } from './api';
import realtime from './ws/realtime';

import logoImg from './assets/logo.png';
import Dashboard from './views/Dashboard';
import Sessions from './views/Sessions';
import SessionDetail from './views/SessionDetail';
import Modules from './views/Modules';
import Loot from './views/Loot';
import Hooklets from './views/Hooklets';
import Builder from './views/Builder';
import HookletBuilder from './views/HookletBuilder';
import Network from './views/Network';
import Listeners from './views/Listeners';
import Settings from './views/Settings';
import Login from './views/Login';
import ChangePassword from './views/ChangePassword';
import Docs from './views/Docs';

function RequireAuth({ children }) {
  const user = getUser();
  if (!hasToken()) {
    return <Navigate to="/login" replace />;
  }
  if (user?.must_change_password) {
    return <Navigate to="/change-password" replace />;
  }
  return children;
}

const NAV_ITEMS = [
  { to: '/',          label: 'Dashboard',  icon: IconGrid },
  { to: '/sessions',  label: 'Sessions',   icon: IconMonitor },
  { to: '/hooklets',  label: 'Hooklets',   icon: IconHook },
  { to: '/builder',          label: 'Builder',       icon: IconWrench },
  { to: '/hooklet-builder', label: 'Auto Builder',  icon: IconTarget },
  { to: '/listeners', label: 'Listeners',  icon: IconRadio },
  { to: '/network',   label: 'Network',    icon: IconGlobe },
  { to: '/modules',   label: 'Modules',    icon: IconBox },
  { to: '/loot',      label: 'Loot',       icon: IconDatabase },
  { to: '/settings',  label: 'Settings',   icon: IconGear },
  { to: '/docs',      label: 'Docs',       icon: IconBook },
];

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const [wsConnected, setWsConnected] = useState(false);

  useEffect(() => {
    if (hasToken()) {
      realtime.connect();
    }
    const unsub1 = realtime.subscribe('_connected', () => setWsConnected(true));
    const unsub2 = realtime.subscribe('_disconnected', () => setWsConnected(false));
    return () => { unsub1(); unsub2(); realtime.disconnect(); };
  }, [location.pathname]);

  if (location.pathname === '/login') {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
      </Routes>
    );
  }

  if (location.pathname === '/change-password') {
    return (
      <Routes>
        <Route path="/change-password" element={<ChangePassword />} />
      </Routes>
    );
  }

  const user = getUser();

  return (
    <RequireAuth>
      <div className="flex h-screen bg-neutral-900">
        <aside className="w-56 flex flex-col bg-gray-900 border-r border-gray-800">
          <div className="px-5 py-4 border-b border-gray-800 flex flex-col items-center">
            <img src={logoImg} alt="DOMinate" className="h-18" />
            <span className="text-gray-500 text-xs font-normal mt-1">Operator Panel</span>
          </div>

          <nav className="flex-1 py-4 space-y-1 px-3">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-gray-800 text-red-400'
                      : 'text-gray-400 hover:bg-gray-800/50 hover:text-gray-200'
                  }`
                }
              >
                <Icon />
                {label}
              </NavLink>
            ))}

            <hr className="border-gray-800 my-3" />

            <button
              onClick={() => navigate('/change-password')}
              className="flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium text-gray-400
                         hover:bg-gray-800/50 hover:text-gray-200 transition-colors w-full text-left"
            >
              <IconKey />
              Change Password
            </button>
          </nav>

          <div className="px-5 py-3 border-t border-gray-800 space-y-2">
            {user && (
              <div className="text-xs text-gray-500">
                Logged in as <span className="text-gray-300">{user.username}</span>
              </div>
            )}
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <span className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-green-500' : 'bg-red-500'}`} />
              {wsConnected ? 'Live' : 'Disconnected'}
            </div>
            <button
              onClick={() => { logout().then(() => { realtime.disconnect(); window.location.href = '/login'; }); }}
              className="text-xs text-gray-500 hover:text-red-400 transition-colors"
            >
              Logout
            </button>
          </div>
        </aside>

        <main className="flex-1 overflow-y-auto">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/sessions" element={<Sessions />} />
            <Route path="/sessions/:id" element={<SessionDetail />} />
            <Route path="/hooklets" element={<Hooklets />} />
            <Route path="/hooklet-builder" element={<HookletBuilder />} />
            <Route path="/builder" element={<Builder />} />
            <Route path="/network" element={<Network />} />
            <Route path="/listeners" element={<Listeners />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/modules" element={<Modules />} />
            <Route path="/loot" element={<Loot />} />
            <Route path="/docs" element={<Docs />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </RequireAuth>
  );
}

function IconGrid() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" />
    </svg>
  );
}

function IconMonitor() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </svg>
  );
}

function IconBox() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z" />
      <path d="M3.27 6.96L12 12.01l8.73-5.05M12 22.08V12" />
    </svg>
  );
}

function IconDatabase() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <ellipse cx="12" cy="5" rx="9" ry="3" />
      <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
      <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
    </svg>
  );
}

function IconHook() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path d="M15.5 3.5a2.12 2.12 0 013 3L7.5 17.5l-4 1 1-4L15.5 3.5z" />
      <path d="M12 8l4 4" />
    </svg>
  );
}

function IconKey() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 11-7.778 7.778 5.5 5.5 0 017.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
    </svg>
  );
}

function IconWrench() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z" />
    </svg>
  );
}

function IconGlobe() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z" />
    </svg>
  );
}

function IconRadio() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path d="M16.72 11.06A10.94 10.94 0 0119 12.55M5 12.55a10.94 10.94 0 012.28-1.49M8.53 16.11a6 6 0 016.95 0M12 20h.01" />
      <circle cx="12" cy="20" r="1" />
    </svg>
  );
}

function IconTarget() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  );
}

function IconBook() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path d="M4 19.5A2.5 2.5 0 016.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z" />
    </svg>
  );
}

function IconGear() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" />
    </svg>
  );
}
