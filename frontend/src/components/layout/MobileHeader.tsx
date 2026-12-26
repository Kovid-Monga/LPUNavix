import { useCampusApp } from '@/context/CampusAppContext';
import { useAdminBlocks } from '@/context/AdminBlocksContext';

export function MobileHeader() {
  const { switchView } = useCampusApp();
  const { openAdminPortal, isAdmin, adminUsername } = useAdminBlocks();
  const adminTitle = isAdmin
    ? `Admin Portal (${adminUsername || 'Signed in'})`
    : 'Admin Portal';

  return (
    <header className="mobile-app-header">
      <div className="mobile-brand-pill" onClick={() => switchView('home')}>
        <img src="/LPUNavix.png" alt="LPUNavix Logo" className="mobile-brand-logo" />
        <div className="mobile-brand-info">
          <div className="mobile-brand-title">
            LPU<span>Navix</span>
          </div>
          <div className="mobile-brand-tagline">Navigate. Explore. Connect.</div>
        </div>
      </div>
      <div className="mobile-header-actions">
        <button
          id="mobile-admin-btn"
          type="button"
          className={`mobile-action-btn admin-btn${isAdmin ? ' admin-logged-in' : ''}`}
          title={adminTitle}
          aria-label={adminTitle}
          onClick={openAdminPortal}
        >
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
          </svg>
          {isAdmin && <span className="admin-status-dot" aria-hidden="true" />}
        </button>
        <button
          type="button"
          className="mobile-action-btn"
          title="Settings"
          onClick={() => switchView('settings')}
        >
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
          </svg>
        </button>
      </div>
    </header>
  );
}
