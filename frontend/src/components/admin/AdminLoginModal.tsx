import React, { useState } from 'react';
import { Shield, X } from 'lucide-react';
import { useAdminBlocks } from '@/context/AdminBlocksContext';

export function AdminLoginModal() {
  const { loginModalOpen, closeLoginModal, login } = useAdminBlocks();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!loginModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(username, password);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-[380px] bg-surface border border-line-light rounded-3xl p-5 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-brand-primary" />
            <h2 className="text-[17px] font-extrabold text-ink-primary">Admin Login</h2>
          </div>
          <button
            type="button"
            onClick={closeLoginModal}
            className="w-8 h-8 rounded-full flex items-center justify-center text-ink-secondary hover:bg-pill"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div>
            <label className="text-[12px] font-semibold text-ink-secondary">Username</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              className="mt-1 w-full bg-app border border-line-light rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink-primary outline-none focus:border-line-focus"
            />
          </div>
          <div>
            <label className="text-[12px] font-semibold text-ink-secondary">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="mt-1 w-full bg-app border border-line-light rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink-primary outline-none focus:border-line-focus"
            />
          </div>
          {error && <div className="text-[12px] font-semibold text-red-500">{error}</div>}
          <button
            type="submit"
            disabled={submitting}
            className="mt-1 w-full py-2.5 rounded-xl bg-brand-primary text-ink-inverse font-bold text-[13.5px] disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
