import { useState } from 'react';
import { useCampusApp } from '@/context/CampusAppContext';

export function CampusLayersCard() {
  const { showRoads, showFootpaths, showBoundary, setPathToggle } = useCampusApp();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div
      className={`map-layer-toggle-card${collapsed ? ' collapsed' : ''}`}
      id="map-layer-toggle-card"
    >
      <button
        className="layer-card-header"
        id="layer-card-toggle-btn"
        type="button"
        onClick={() => setCollapsed((c) => !c)}
      >
        <div className="layer-card-title">
          <span className="layer-title-text">Campus Layers</span>
        </div>
        <div className="layer-collapse-icon" id="layer-collapse-icon">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            style={{ transform: collapsed ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }}
          >
            <polyline points="18 15 12 9 6 15"></polyline>
          </svg>
        </div>
      </button>

      {!collapsed && (
        <div className="layer-toggle-items" id="layer-toggle-items">
          <label className="layer-checkbox-row">
            <input
              type="checkbox"
              id="toggle-roads-chk"
              checked={showRoads}
              onChange={(e) => setPathToggle('roads', e.target.checked)}
            />
            <div className="legend-preview legend-preview-road"></div>
            <span className="layer-chk-label">Vehicle Roads</span>
          </label>

          <label className="layer-checkbox-row">
            <input
              type="checkbox"
              id="toggle-footpaths-chk"
              checked={showFootpaths}
              onChange={(e) => setPathToggle('footpaths', e.target.checked)}
            />
            <div className="legend-preview legend-preview-footpath"></div>
            <span className="layer-chk-label">Footpaths</span>
          </label>

          <label className="layer-checkbox-row">
            <input
              type="checkbox"
              id="toggle-boundary-chk"
              checked={showBoundary}
              onChange={(e) => setPathToggle('boundary', e.target.checked)}
            />
            <div className="legend-preview legend-preview-boundary"></div>
            <span className="layer-chk-label">Campus Boundary</span>
          </label>
        </div>
      )}
    </div>
  );
}
