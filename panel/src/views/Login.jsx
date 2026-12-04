import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { login } from '../api';
import logoImg from '../assets/logo.png';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('Username and password are required');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const data = await login(username.trim(), password);
      if (data.must_change_password) {
        navigate('/change-password', { replace: true });
      } else {
        navigate('/', { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-900">
      <div className="w-full max-w-lg">
        <div className="text-center mb-8">
          <img src={logoImg} alt="DOMinate" className="w-full mx-auto mb-3" />
          <p className="text-gray-500 text-sm">Browser Post-Exploitation Framework</p>
          <p className="text-gray-600 text-xs mt-0.5">Operator Panel</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-gray-900 border border-gray-800 rounded-lg p-6 space-y-4"
        >
          <div>
            <label className="block text-sm text-gray-400 mb-1.5">Username</label>
            <input
              type="text"
              value={username}
              onChange={(e) => { setUsername(e.target.value); setError(''); }}
              placeholder="Enter username"
              autoFocus
              autoComplete="username"
              className="w-full px-3 py-2 bg-neutral-900 border border-gray-700 rounded-md text-gray-200
                         font-mono text-sm placeholder-gray-600
                         focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500/30
                         transition-colors"
            />
          </div>

          <div>
            <label className="block text-sm text-gray-400 mb-1.5">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => { setPassword(e.target.value); setError(''); }}
              placeholder="Enter password"
              autoComplete="current-password"
              className="w-full px-3 py-2 bg-neutral-900 border border-gray-700 rounded-md text-gray-200
                         font-mono text-sm placeholder-gray-600
                         focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500/30
                         transition-colors"
            />
          </div>

          {error && (
            <p className="text-red-400 text-xs">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 bg-red-600 hover:bg-red-500 disabled:bg-gray-700 disabled:text-gray-500
                       text-white text-sm font-medium rounded-md transition-colors
                       focus:outline-none focus:ring-2 focus:ring-red-500/50"
          >
            {loading ? 'Authenticating...' : 'Login'}
          </button>
        </form>

        <p className="text-center text-gray-700 text-xs mt-4">
          Authorized access only. All activity is logged.
        </p>
      </div>
    </div>
  );
}
