import { useEffect, useState } from 'react';
import { useCampusApp } from '@/context/CampusAppContext';

export function RouteTopbar() {
  const { routePreviewOpen, activeRoute, routeOrigin, routeDest, routeStops, swapRouteEndpoints, clearRoute, openShareModal } =
    useCampusApp();
  const [menuOpen, setMenuOpen] = useState(false);

  const visible = Boolean(routePreviewOpen && activeRoute);

  useEffect(() => {
    if (!visible) setMenuOpen(false);
  }, [visible]);

  return (
    <div
      id="gmaps-route-topbar"
      className="gmaps-route-topbar"
      style={{ display: visible ? 'block' : 'none' }}
    >
      <div className="gmaps-topbar-card">
        <div className="gmaps-topbar-row">
          <div className="gmaps-topbar-indicator">
            <div className="gmaps-ring-origin"></div>
          </div>
          <div className="gmaps-topbar-input-wrap">
            <input
              id="gmaps-topbar-origin-input"
              className="gmaps-topbar-input"
              type="search"
              readOnly
              value={routeOrigin?.name || 'Your location'}
              placeholder="Starting location..."
            />
          </div>
          <button
            id="gmaps-topbar-menu-btn"
            className="gmaps-topbar-icon-btn"
            title="More options"
            type="button"
            onClick={() => setMenuOpen((m) => !m)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="5" r="2"></circle>
              <circle cx="12" cy="12" r="2"></circle>
              <circle cx="12" cy="19" r="2"></circle>
            </svg>
          </button>
        </div>

        <div id="gmaps-topbar-stops-container" className="gmaps-topbar-stops-container">
          {routeStops.map((s, idx) => (
            <div key={idx} className="gmaps-topbar-row">
              <div className="gmaps-topbar-indicator">
                <div className="direction-panel-stop-dot">{idx + 1}</div>
              </div>
              <div className="gmaps-topbar-input-wrap">
                <input className="gmaps-topbar-input" type="search" readOnly value={s.name || `Stop ${idx + 1}`} />
              </div>
            </div>
          ))}
        </div>

        <div className="gmaps-topbar-connector">
          <div className="gmaps-connector-dots">
            <span></span>
            <span></span>
            <span></span>
          </div>
        </div>

        <div className="gmaps-topbar-row">
          <div className="gmaps-topbar-indicator">
            <div className="gmaps-pin-dest">
              <svg width="16" height="20" viewBox="0 0 24 28" fill="none">
                <path d="M12 0C5.37 0 0 5.37 0 12C0 21 12 28 12 28C12 28 24 21 24 12C24 5.37 18.63 0 12 0Z" fill="#ea4335" />
                <circle cx="12" cy="11" r="4.5" fill="#ffffff" />
              </svg>
            </div>
          </div>
          <div className="gmaps-topbar-input-wrap">
            <input
              id="gmaps-topbar-dest-input"
              className="gmaps-topbar-input"
              type="search"
              readOnly
              value={routeDest?.name || ''}
              placeholder="Choose destination..."
            />
          </div>
          <button
            id="gmaps-topbar-swap-btn"
            className="gmaps-topbar-icon-btn"
            title="Swap locations"
            type="button"
            onClick={swapRouteEndpoints}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="7" y1="19" x2="7" y2="5"></line>
              <polyline points="3 9 7 5 11 9"></polyline>
              <line x1="17" y1="5" x2="17" y2="19"></line>
              <polyline points="13 15 17 19 21 15"></polyline>
            </svg>
          </button>
        </div>

        <div
          id="gmaps-topbar-menu-dropdown"
          className="gmaps-topbar-menu-dropdown"
          style={{ display: menuOpen ? 'flex' : 'none' }}
        >
          <button
            id="menu-opt-swap"
            className="menu-opt-item"
            type="button"
            onClick={() => {
              setMenuOpen(false);
              swapRouteEndpoints();
            }}
          >
            <span>Reverse Route</span>
          </button>
          <button
            id="menu-opt-share"
            className="menu-opt-item"
            type="button"
            onClick={() => {
              setMenuOpen(false);
              if (routeDest) openShareModal({ id: routeDest.id || routeDest.name, name: routeDest.name, coords: routeDest.coords });
            }}
          >
            <span>Share Route</span>
          </button>
          <button
            id="menu-opt-clear"
            className="menu-opt-item text-danger"
            type="button"
            onClick={() => {
              setMenuOpen(false);
              clearRoute();
            }}
          >
            <span>Clear Route</span>
          </button>
        </div>
      </div>
    </div>
  );
}
