import type { ActiveView } from '@/types/campus';
import { useCampusApp } from '@/context/CampusAppContext';

export function MobileBottomNav() {
  const { activeView, switchView } = useCampusApp();

  const isActive = (view: ActiveView) => activeView === view || (view === 'map' && activeView === 'home');

  return (
    <nav className="mobile-bottom-nav">
      <button
        type="button"
        className={`mobile-nav-item${isActive('map') ? ' active' : ''}`}
        data-view="map"
        title="Map"
        onClick={() => switchView('map')}
      >
        <div className="mobile-nav-icon-wrap">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"></polygon>
            <line x1="8" y1="2" x2="8" y2="18"></line>
            <line x1="16" y1="6" x2="16" y2="22"></line>
          </svg>
        </div>
        <span>Map</span>
        <div className="nav-active-dot"></div>
      </button>

      <button
        type="button"
        className={`mobile-nav-item${isActive('directions') ? ' active' : ''}`}
        data-view="directions"
        title="Directions"
        onClick={() => switchView('directions')}
      >
        <div className="mobile-nav-icon-wrap">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="3 11 22 2 13 21 11 13 3 11"></polygon>
          </svg>
        </div>
        <span>Directions</span>
        <div className="nav-active-dot"></div>
      </button>

      <button
        type="button"
        className={`mobile-nav-item${isActive('karts') ? ' active' : ''}`}
        data-view="karts"
        title="Karts"
        onClick={() => switchView('karts')}
      >
        <div className="mobile-nav-icon-wrap">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="1" y="3" width="15" height="13"></rect>
            <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon>
            <circle cx="5.5" cy="18.5" r="2.5"></circle>
            <circle cx="18.5" cy="18.5" r="2.5"></circle>
          </svg>
        </div>
        <span>Karts</span>
        <div className="nav-active-dot"></div>
      </button>
    </nav>
  );
}
