import { useCampusApp } from '@/context/CampusAppContext';

export function FloatingMapControls() {
  const { mapEngineRef, toggleLayerMode, layerMode, compassBearing, toggleAssistant } = useCampusApp();

  return (
    <div className="map-floating-controls">
      <button
        id="ctrl-floating-layers"
        className={`map-ctrl-btn${layerMode === 'satellite' ? ' active' : ''}`}
        title="Toggle Map Layers"
        type="button"
        onClick={toggleLayerMode}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="12 2 2 7 12 12 22 7 12 2"></polygon>
          <polyline points="2 17 12 22 22 17"></polyline>
          <polyline points="2 12 12 17 22 12"></polyline>
        </svg>
      </button>

      <button
        id="ctrl-recenter"
        className="map-ctrl-btn"
        title="My Location"
        type="button"
        onClick={() => mapEngineRef.current?.locateUser()}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="7"></circle>
          <circle cx="12" cy="12" r="2" fill="currentColor"></circle>
          <line x1="12" y1="2" x2="12" y2="5"></line>
          <line x1="12" y1="19" x2="12" y2="22"></line>
          <line x1="2" y1="12" x2="5" y2="12"></line>
          <line x1="19" y1="12" x2="22" y2="12"></line>
        </svg>
      </button>

      <button
        id="ctrl-compass"
        className="map-ctrl-btn ctrl-compass-btn"
        title="Reset Orientation to North"
        type="button"
        onClick={() => mapEngineRef.current?.resetNorth()}
      >
        <div className="compass-dial" style={{ transform: `rotate(${-compassBearing}deg)` }}>
          <svg className="compass-needle" viewBox="0 0 36 36" fill="none">
            <polygon points="18,5 26,24 18,20 10,24" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" strokeLinejoin="round" />
            <polygon points="18,31 26,24 18,20 10,24" fill="#cbd5e1" />
            <circle cx="18" cy="20" r="2.5" fill="#1e293b" />
          </svg>
        </div>
      </button>

      <button
        id="ctrl-zoom-in"
        className="map-ctrl-btn"
        title="Zoom In"
        type="button"
        onClick={() => mapEngineRef.current?.zoomIn()}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <line x1="12" y1="5" x2="12" y2="19"></line>
          <line x1="5" y1="12" x2="19" y2="12"></line>
        </svg>
      </button>

      <button
        id="ctrl-zoom-out"
        className="map-ctrl-btn"
        title="Zoom Out"
        type="button"
        onClick={() => mapEngineRef.current?.zoomOut()}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <line x1="5" y1="12" x2="19" y2="12"></line>
        </svg>
      </button>

      <button
        id="ctrl-assistant-fab"
        className="map-ctrl-btn ctrl-assistant-btn"
        title="Campus AI Assistant"
        type="button"
        aria-label="Campus AI Assistant"
        onClick={toggleAssistant}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
          <circle cx="9" cy="10" r="1" fill="currentColor"></circle>
          <circle cx="15" cy="10" r="1" fill="currentColor"></circle>
        </svg>
        <span className="ctrl-assistant-sparkle"></span>
      </button>
    </div>
  );
}
