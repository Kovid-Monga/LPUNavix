import { useState } from 'react';
import { useCampusApp } from '@/context/CampusAppContext';

export function ShareModal() {
  const { shareTarget, closeShareModal, showToast } = useCampusApp();
  const [copied, setCopied] = useState(false);

  const shareUrl = shareTarget
    ? `${window.location.origin}${window.location.pathname}?loc=${encodeURIComponent(shareTarget.id || shareTarget.name)}`
    : '';
  const shareText = shareTarget ? `Check out ${shareTarget.name} on LPUNavix: ${shareUrl}` : '';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      showToast('Link copied to clipboard!');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('Please copy the link manually.');
    }
  };

  return (
    <div id="share-modal-overlay" className="share-modal-overlay" style={{ display: shareTarget ? 'flex' : 'none' }}>
      <div className="share-modal-backdrop" id="share-modal-backdrop" onClick={closeShareModal}></div>
      <div className="share-modal-card">
        <div className="share-modal-header">
          <div className="share-modal-title">Share Location</div>
          <button className="share-modal-close-btn" id="share-modal-close-btn" type="button" title="Close Share Dialog" onClick={closeShareModal}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

        <div className="share-modal-body">
          <div className="share-loc-preview">
            <div className="share-loc-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                <circle cx="12" cy="10" r="3"></circle>
              </svg>
            </div>
            <div className="share-loc-details">
              <div className="share-loc-name" id="share-modal-loc-name">{shareTarget?.name || ''}</div>
              <div className="share-loc-sub">Lovely Professional University Campus</div>
            </div>
          </div>

          <div className="share-link-row">
            <input type="text" id="share-modal-link-input" className="share-link-input" value={shareUrl} readOnly spellCheck={false} />
            <button type="button" id="share-modal-copy-btn" className="share-copy-btn" onClick={handleCopy}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
              </svg>
              <span id="share-copy-text">{copied ? 'Copied!' : 'Copy'}</span>
            </button>
          </div>

          <div className="share-options-label">Share to</div>
          <div className="share-options-grid">
            <button className="share-opt-btn" id="share-opt-whatsapp" type="button" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank')}>
              <div className="share-opt-icon whatsapp-bg">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M17.472 14.382c-.301-.15-1.78-.879-2.056-.98-.276-.1-.477-.15-.678.15-.2.3-.778.98-.953 1.18-.175.2-.351.226-.652.075-.301-.15-1.272-.469-2.423-1.496-.896-.799-1.5-1.787-1.676-2.088-.175-.301-.019-.464.132-.614.136-.135.301-.351.451-.527.151-.175.201-.3.301-.5.101-.2.05-.376-.025-.526-.075-.15-.678-1.634-.929-2.239-.245-.589-.494-.509-.678-.518-.175-.009-.376-.01-.577-.01-.2 0-.527.075-.803.376s-1.054 1.03-1.054 2.511c0 1.482 1.079 2.912 1.23 3.113.15.201 2.124 3.243 5.145 4.548.719.311 1.28.497 1.718.636.722.23 1.378.198 1.898.12.579-.087 1.78-.727 2.03-1.429.25-.702.25-1.304.175-1.429-.075-.125-.276-.2-.577-.35zM12.04 2C6.51 2 2.03 6.48 2.03 12.01c0 1.97.57 3.81 1.57 5.37L2 22l4.78-1.53c1.5 1.02 3.3 1.58 5.26 1.58 5.53 0 10.01-4.48 10.01-10.01C22.05 6.48 17.57 2 12.04 2z" />
                </svg>
              </div>
              <span>WhatsApp</span>
            </button>

            <button className="share-opt-btn" id="share-opt-telegram" type="button" onClick={() => window.open(`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareTarget?.name || '')}`, '_blank')}>
              <div className="share-opt-icon telegram-bg">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 0 0-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.75-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z" />
                </svg>
              </div>
              <span>Telegram</span>
            </button>

            <button className="share-opt-btn" id="share-opt-twitter" type="button" onClick={() => window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}`, '_blank')}>
              <div className="share-opt-icon twitter-bg">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </div>
              <span>X / Twitter</span>
            </button>

            <button className="share-opt-btn" id="share-opt-email" type="button" onClick={() => (window.location.href = `mailto:?subject=${encodeURIComponent(shareTarget?.name || 'LPUNavix Location')}&body=${encodeURIComponent(shareText)}`)}>
              <div className="share-opt-icon email-bg">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path>
                  <polyline points="22,6 12,13 2,6"></polyline>
                </svg>
              </div>
              <span>Email</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
