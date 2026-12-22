import { useCampusApp } from '@/context/CampusAppContext';
import { formatDistance } from '@/engines/roadGraph';

export function ActiveNavBar() {
  const { activeNavRunning, activeRoute, routeDest, endActiveNavigation } = useCampusApp();

  return (
    <div
      id="mobile-nav-eta-bar"
      className={`mobile-nav-eta-bar${activeNavRunning && activeRoute ? ' active' : ''}`}
      style={{ display: activeNavRunning && activeRoute ? 'flex' : 'none' }}
    >
      <div className="eta-stats-left">
        <div className="eta-duration-text" id="eta-duration-val">
          {activeRoute ? `${activeRoute.durationMin} min` : '--'}
        </div>
        <div>
          <div className="eta-distance-text" id="eta-distance-val">
            {activeRoute ? `${formatDistance(activeRoute.distanceM)} remaining` : ''}
          </div>
          <div className="eta-time-text" id="eta-target-time">
            Arriving at {routeDest?.name || 'Destination'}
          </div>
        </div>
      </div>
      <button className="eta-close-btn" type="button" title="End Navigation" onClick={endActiveNavigation}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </button>
    </div>
  );
}
