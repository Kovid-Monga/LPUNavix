import { Check, Copy, X } from 'lucide-react';
import { useState } from 'react';
import { useCampusApp } from '@/context/CampusAppContext';

export function ShareModal() {
  const { shareTarget, closeShareModal, showToast } = useCampusApp();
  const [copied, setCopied] = useState(false);

  if (!shareTarget) return null;

  const shareUrl = `${window.location.origin}${window.location.pathname}?loc=${encodeURIComponent(shareTarget.id || shareTarget.name)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      showToast('Link copied to clipboard!');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('Could not copy automatically. Please copy the link manually.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-[400px] bg-surface border border-line-light rounded-3xl p-5 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[16px] font-extrabold text-ink-primary">Share Location</h2>
          <button
            type="button"
            onClick={closeShareModal}
            className="w-8 h-8 rounded-full flex items-center justify-center text-ink-secondary hover:bg-pill"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 bg-card border border-line-light rounded-2xl mb-3">
          <div className="text-[14px] font-bold text-ink-primary">{shareTarget.name}</div>
          {shareTarget.location_notation && (
            <div className="text-[12px] text-ink-secondary">{shareTarget.location_notation}</div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <input
            readOnly
            value={shareUrl}
            className="flex-1 bg-app border border-line-light rounded-xl px-3 py-2 text-[12px] text-ink-primary outline-none"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="px-3.5 py-2 rounded-xl bg-brand-primary text-ink-inverse font-bold text-[12.5px] flex items-center gap-1.5"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
