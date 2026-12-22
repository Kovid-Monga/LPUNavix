import { useEffect, useState } from 'react';
import { useCampusApp } from '@/context/CampusAppContext';
import { findLocationByIdOrName, getCampusCenter, getLocationCoords } from '@/services/campusData';
import { formatDistance } from '@/engines/roadGraph';
import { SidePanelDrawer } from '@/components/panels/SidePanelDrawer';

export function DirectionsPanel() {
  const {
    activePanel,
    closePanels,
    routeOrigin,
    setRouteOrigin,
    routeDest,
    setRouteDest,
    routeStops,
    updateRouteStop,
    removeRouteStop,
    swapRouteEndpoints,
    activeRoute,
    startDirectionsTo,
    mapEngineRef,
    showToast,
  } = useCampusApp();

  const [originText, setOriginText] = useState(routeOrigin?.name || 'Your location');
  const [destText, setDestText] = useState(routeDest?.name || '');

  useEffect(() => {
    if (routeOrigin?.name) setOriginText(routeOrigin.name);
  }, [routeOrigin?.name]);

  useEffect(() => {
    if (routeDest?.name) setDestText(routeDest.name);
  }, [routeDest?.name]);

  const resolveEndpoint = (val: string) => {
    const clean = val.trim();
    if (!clean) return null;
    if (clean.toLowerCase() === 'your location') {
      return { name: 'Your location', coords: mapEngineRef.current?.currentUserCoords || getCampusCenter() };
    }
    const found = findLocationByIdOrName(clean);
    if (!found) return null;
    const coords = getLocationCoords(found);
    return coords ? { id: found.id, name: found.name, coords } : null;
  };

  const quickSelectDest = (name: string) => {
    setDestText(name);
    const orig = resolveEndpoint(originText) || {
      name: 'Your location',
      coords: mapEngineRef.current?.currentUserCoords || getCampusCenter(),
    };
    const dst = resolveEndpoint(name);
    if (!dst) {
      showToast(`Could not find "${name}".`);
      return;
    }
    setRouteOrigin(orig);
    setRouteDest(dst);
    startDirectionsTo(dst, orig, routeStops);
  };

  const handleFindRoute = () => {
    const orig = resolveEndpoint(originText) || routeOrigin;
    const dst = resolveEndpoint(destText) || routeDest;
    if (!orig || !dst) {
      showToast('Please enter a valid starting location and destination.');
      return;
    }
    startDirectionsTo(dst, orig, routeStops);
  };

  return (
    <SidePanelDrawer
      id="directions-panel"
      title="Directions"
      subtitle="Campus Navigation Guide"
      open={activePanel === 'directions-panel'}
      onClose={closePanels}
      icon={
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <polygon points="3 11 22 2 13 21 11 13 3 11"></polygon>
        </svg>
      }
    >
      <div className="directions-inputs-card">
        <div className="input-location-row">
          <span className="location-dot-icon dot-origin" title="Starting Location"></span>
          <input
            id="direction-origin-input"
            className="input-location-field"
            type="search"
            name="campus_route_origin"
            placeholder="Starting point (e.g. Your location)"
            value={originText}
            onChange={(e) => setOriginText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleFindRoute()}
            autoComplete="off"
          />
        </div>

        <div id="direction-panel-stops-container" className="direction-panel-stops-container">
          {routeStops.map((stop, idx) => (
            <div key={idx} className="direction-panel-stop-row">
              <div className="direction-panel-stop-dot">{idx + 1}</div>
              <div className="direction-panel-stop-input-wrap">
                <input
                  className="direction-panel-stop-input"
                  type="search"
                  value={stop.name}
                  placeholder={`Stop ${idx + 1}`}
                  onChange={(e) => {
                    const found = findLocationByIdOrName(e.target.value);
                    updateRouteStop(idx, {
                      id: found?.id,
                      name: e.target.value,
                      coords: (found && getLocationCoords(found)) || stop.coords,
                    });
                  }}
                />
              </div>
              <button
                type="button"
                className="direction-panel-stop-remove-btn"
                title="Remove stop"
                onClick={() => removeRouteStop(idx)}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            </div>
          ))}
        </div>

        <div className="input-location-row">
          <span className="location-dot-icon dot-dest" title="Destination Location"></span>
          <input
            id="direction-dest-input"
            className="input-location-field"
            type="search"
            name="campus_route_dest"
            placeholder="Choose destination (e.g. Block 25, UniMall)"
            value={destText}
            onChange={(e) => setDestText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleFindRoute()}
            autoComplete="off"
          />
        </div>

        <button
          id="swap-directions-btn"
          type="button"
          className="swap-locations-btn"
          title="Swap locations"
          onClick={() => {
            swapRouteEndpoints();
            setOriginText(destText);
            setDestText(originText);
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <line x1="7" y1="17" x2="17" y2="17"></line>
            <polyline points="13 21 17 17 13 13"></polyline>
            <line x1="17" y1="7" x2="7" y2="7"></line>
            <polyline points="11 3 7 7 11 11"></polyline>
          </svg>
        </button>

        <div className="directions-actions-row">
          <button
            id="find-route-btn"
            className="btn-primary find-route-action-btn"
            type="button"
            onClick={handleFindRoute}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polygon points="3 11 22 2 13 21 11 13 3 11"></polygon>
            </svg>
            <span>Get Direction</span>
          </button>
        </div>

        <div className="directions-quick-chips">
          <button
            type="button"
            className="quick-chip"
            onClick={() => {
              setOriginText('Your location');
              if (destText) quickSelectDest(destText);
            }}
          >
            📍 My Location
          </button>
          <button type="button" className="quick-chip" onClick={() => quickSelectDest('Block 25 (CSE)')}>
            Block 25
          </button>
          <button type="button" className="quick-chip" onClick={() => quickSelectDest('Block 31 (Admin)')}>
            Block 31
          </button>
          <button type="button" className="quick-chip" onClick={() => quickSelectDest('Block 34 (CSE)')}>
            Block 34
          </button>
          <button type="button" className="quick-chip" onClick={() => quickSelectDest('Block 1')}>
            Block 1
          </button>
        </div>
      </div>

      {activeRoute && (
        <div className="directions-summary-card" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontWeight: 800, fontSize: '18px', color: 'var(--text-primary)' }}>
              {activeRoute.durationMin} min{' '}
              <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-muted)' }}>
                ({formatDistance(activeRoute.distanceM)})
              </span>
            </div>
            {activeRoute.isDetour && <span className="badge badge-warning">Detour</span>}
          </div>
          <div className="steps-list">
            {activeRoute.steps.map((s, idx) => (
              <div key={idx} className="step-item" style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '12.5px', padding: '6px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{s.instruction}</span>
                {s.distanceM > 0 && <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{formatDistance(s.distanceM)}</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </SidePanelDrawer>
  );
}
