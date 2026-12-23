import { useState } from 'react';
import { useCampusApp } from '@/context/CampusAppContext';
import { formatDistance } from '@/engines/roadGraph';

export function RoutePreviewSheet() {
  const {
    routePreviewOpen,
    activeRoute,
    walkRoute,
    driveRoute,
    routeMode,
    setRouteMode,
    routeStops,
    startActiveNavigation,
    addRouteStop,
    routeDest,
    openShareModal,
    clearRoute,
  } = useCampusApp();
  const [showMaxAlert, setShowMaxAlert] = useState(false);

  const handleAddStop = () => {
    if (routeStops.length >= 3) {
      setShowMaxAlert(true);
      window.setTimeout(() => setShowMaxAlert(false), 2200);
      return;
    }
    addRouteStop();
  };

  const walkDist = walkRoute ? formatDistance(walkRoute.distanceM) : '--';
  const walkMin = walkRoute ? `${walkRoute.durationMin} min` : '--';
  const driveDist = driveRoute ? formatDistance(driveRoute.distanceM) : '--';
  const driveMin = driveRoute ? `${driveRoute.durationMin} min` : '--';

  return (
    <div
      id="gmaps-route-preview-sheet"
      className="gmaps-route-preview-sheet"
      style={{ display: routePreviewOpen && activeRoute ? 'block' : 'none' }}
    >
      <div className="gmaps-sheet-handle"></div>

      <div className="gmaps-sheet-header">
        <div className="gmaps-sheet-header-text">
          <h2 className="gmaps-sheet-title">Your route</h2>
          <p className="gmaps-sheet-subtitle">
            {activeRoute?.isDetour ? 'Detour applied to avoid closure' : 'Get to your destination easily'}
          </p>
        </div>
        <button
          id="gmaps-preview-close-btn"
          className="gmaps-circle-btn gmaps-close-btn"
          title="Exit Route Preview"
          type="button"
          onClick={clearRoute}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>

      <div className="gmaps-mode-pills-row">
        <button
          className={`gmaps-mode-tab gmaps-mode-pill${routeMode === 'walking' ? ' active' : ''}`}
          data-mode="walking"
          type="button"
          onClick={() => setRouteMode('walking')}
        >
          <span className="mode-pill-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="13.5" cy="5.5" r="2" />
              <path d="M9.8 8.9L7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3C14.8 12 16.8 13 19 13v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1L6 8.3V13h2V9.6l1.8-.7z" />
            </svg>
          </span>
          <div className="mode-pill-meta">
            <div className="mode-pill-header">
              <span className="mode-pill-label">Walk</span>
              <span id="gmaps-tab-walk-dist" className="mode-pill-dist">{walkDist}</span>
            </div>
            <span id="gmaps-tab-walk-time" className="mode-pill-time">{walkMin}</span>
          </div>
        </button>

        <button
          className={`gmaps-mode-tab gmaps-mode-pill${routeMode === 'drive' ? ' active' : ''}`}
          data-mode="drive"
          type="button"
          onClick={() => setRouteMode('drive')}
        >
          <span className="mode-pill-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z" />
            </svg>
          </span>
          <div className="mode-pill-meta">
            <div className="mode-pill-header">
              <span className="mode-pill-label">Kart</span>
              <span id="gmaps-tab-drive-dist" className="mode-pill-dist">{driveDist}</span>
            </div>
            <span id="gmaps-tab-drive-time" className="mode-pill-time">{driveMin}</span>
          </div>
        </button>
      </div>

      <div className="gmaps-preview-stats-section">
        <div className="gmaps-preview-stats-row">
          <span id="gmaps-preview-duration" className="gmaps-preview-duration">
            {activeRoute ? `${activeRoute.durationMin} min` : '--'}
          </span>
          <span id="gmaps-preview-dist" className="gmaps-preview-dist">
            ({activeRoute ? formatDistance(activeRoute.distanceM) : '--'})
          </span>
        </div>
        <div className="gmaps-preview-subtitle">
          {walkRoute && driveRoute
            ? `Kart: ${driveMin} (${driveDist}) • Walk: ${walkMin} (${walkDist})`
            : 'Recommended route'}
        </div>
      </div>

      <div className="gmaps-action-pills-row">
        <button
          id="gmaps-start-action-btn"
          className="gmaps-action-pill pill-start"
          type="button"
          onClick={startActiveNavigation}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="3 11 22 2 13 21 11 13 3 11"></polygon>
          </svg>
          <span>Start</span>
        </button>

        <div className="gmaps-add-stop-btn-wrap">
          <button
            id="gmaps-add-stops-action-btn"
            className="gmaps-action-pill pill-secondary"
            type="button"
            onClick={handleAddStop}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19"></line>
              <line x1="5" y1="12" x2="19" y2="12"></line>
            </svg>
            <span>Add stop</span>
          </button>
          <div
            id="gmaps-add-stop-cloud-alert"
            className="gmaps-cloud-alert"
            style={{ display: showMaxAlert ? 'block' : 'none' }}
          >
            <div className="cloud-alert-body">You can add up to 3 stops</div>
            <div className="cloud-alert-arrow"></div>
          </div>
        </div>

        <button
          id="gmaps-share-action-btn"
          className="gmaps-action-pill pill-circle-share"
          title="Share route"
          type="button"
          onClick={() => routeDest && openShareModal({ id: routeDest.id || routeDest.name, name: routeDest.name, coords: routeDest.coords })}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="18" cy="5" r="3"></circle>
            <circle cx="6" cy="12" r="3"></circle>
            <circle cx="18" cy="19" r="3"></circle>
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>
            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>
          </svg>
        </button>
      </div>
    </div>
  );
}
