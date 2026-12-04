import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { changePassword, getUser } from '../api';

export default function ChangePassword() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const user = getUser();
  const isForced = user?.must_change_password;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError('All fields are required');
      return;
    }

    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('New passwords do not match');
      return;
    }

    if (newPassword === currentPassword) {
      setError('New password must be different from current');
      return;
    }

    setLoading(true);
    try {
      await changePassword(currentPassword, newPassword);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Failed to change password');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-900">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold tracking-wider">
            <span className="text-red-400">DOM</span><span className="text-gray-300">inate</span>
          </h1>
          {isForced ? (
            <div className="mt-3">
              <p className="text-yellow-400 text-sm font-medium">Password change required</p>
              <p className="text-gray-500 text-xs mt-1">You must change your password before continuing</p>
            </div>
          ) : (
            <p className="text-gray-500 text-sm mt-1">Change Password</p>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-gray-900 border border-gray-800 rounded-lg p-6 space-y-4"
        >
          <div>
            <label className="block text-sm text-gray-400 mb-1.5">Current Password</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => { setCurrentPassword(e.target.value); setError(''); }}
              placeholder="Enter current password"
              autoFocus
              autoComplete="current-password"
              className="w-full px-3 py-2 bg-neutral-900 border border-gray-700 rounded-md text-gray-200
                         font-mono text-sm placeholder-gray-600
                         focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500/30
                         transition-colors"
            />
          </div>

          <div>
            <label className="block text-sm text-gray-400 mb-1.5">New Password</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => { setNewPassword(e.target.value); setError(''); }}
              placeholder="Enter new password (min 6 chars)"
              autoComplete="new-password"
              className="w-full px-3 py-2 bg-neutral-900 border border-gray-700 rounded-md text-gray-200
                         font-mono text-sm placeholder-gray-600
                         focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500/30
                         transition-colors"
            />
          </div>

          <div>
            <label className="block text-sm text-gray-400 mb-1.5">Confirm New Password</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => { setConfirmPassword(e.target.value); setError(''); }}
              placeholder="Confirm new password"
              autoComplete="new-password"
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
            {loading ? 'Changing...' : 'Change Password'}
          </button>

          {!isForced && (
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="w-full py-2 text-gray-500 hover:text-gray-300 text-sm transition-colors"
            >
              Cancel
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
