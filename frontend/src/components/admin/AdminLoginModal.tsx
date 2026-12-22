import React, { useState } from 'react';
import { useAdminBlocks } from '@/context/AdminBlocksContext';

export function AdminLoginModal() {
  const { loginModalOpen, closeLoginModal, login } = useAdminBlocks();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await login(username, password);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid username or password.');
    }
  };

  return (
    <div id="admin-login-modal" className="admin-modal-overlay" style={{ display: loginModalOpen ? 'flex' : 'none' }}>
      <div className="admin-modal-card">
        <div className="admin-modal-header">
          <div>
            <div className="admin-modal-title">Admin Portal</div>
            <div className="admin-modal-subtitle">Authorized campus road & closure management</div>
          </div>
          <button className="admin-modal-close" type="button" onClick={closeLoginModal}>✕</button>
        </div>
        <form id="admin-login-form" onSubmit={handleSubmit}>
          {error && (
            <div
              id="admin-login-error"
              style={{ color: '#dc2626', fontSize: '12.5px', background: '#fef2f2', border: '1px solid #fecaca', padding: '8px 12px', borderRadius: '8px', marginBottom: '12px', fontWeight: 600 }}
            >
              {error}
            </div>
          )}
          <div className="admin-input-group">
            <label htmlFor="admin-user-input">Username</label>
            <input
              id="admin-user-input"
              className="admin-text-input"
              type="text"
              placeholder="Enter admin username"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>
          <div className="admin-input-group">
            <label htmlFor="admin-pass-input">Password</label>
            <input
              id="admin-pass-input"
              className="admin-text-input"
              type="password"
              placeholder="Enter admin password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="admin-primary-btn">Sign In to Admin</button>
        </form>
      </div>
    </div>
  );
}
