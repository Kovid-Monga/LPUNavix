import { useCampusApp } from '@/context/CampusAppContext';

export function FeatureBar() {
  const { switchView, mapEngineRef } = useCampusApp();

  return (
    <footer className="app-feature-bar">
      <div className="feature-pill" onClick={() => document.getElementById('global-search-input')?.focus()}>
        <div className="feature-pill-icon">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
            <circle cx="12" cy="10" r="3"></circle>
          </svg>
        </div>
        <div>
          <div className="feature-pill-title">Find Anything</div>
          <div className="feature-pill-sub">Buildings, hostels, venues</div>
        </div>
      </div>

      <div className="feature-pill" onClick={() => switchView('directions')}>
        <div className="feature-pill-icon">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <polygon points="3 11 22 2 13 21 11 13 3 11"></polygon>
          </svg>
        </div>
        <div>
          <div className="feature-pill-title">Easy Navigation</div>
          <div className="feature-pill-sub">Turn-by-turn guidance</div>
        </div>
      </div>

      <div className="feature-pill" onClick={() => switchView('karts')}>
        <div className="feature-pill-icon">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <rect x="1" y="3" width="15" height="13"></rect>
            <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon>
          </svg>
        </div>
        <div>
          <div className="feature-pill-title">Live Tracking</div>
          <div className="feature-pill-sub">Real-time campus karts</div>
        </div>
      </div>

      <div className="feature-pill" onClick={() => mapEngineRef.current?.locateUser()}>
        <div className="feature-pill-icon">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <circle cx="12" cy="12" r="10"></circle>
            <circle cx="12" cy="12" r="3"></circle>
          </svg>
        </div>
        <div>
          <div className="feature-pill-title">You Are Here</div>
          <div className="feature-pill-sub">Live position orient</div>
        </div>
      </div>

      <div className="feature-pill">
        <div className="feature-pill-icon" style={{ background: '#fee2e2', color: '#dc2626' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
          </svg>
        </div>
        <div>
          <div className="feature-pill-title">Made for LPU</div>
          <div className="feature-pill-sub">Tailored for campus</div>
        </div>
      </div>
    </footer>
  );
}
