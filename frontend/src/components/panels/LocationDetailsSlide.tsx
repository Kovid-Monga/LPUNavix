import { useCampusApp } from '@/context/CampusAppContext';
import { getGroupMembers, getLocationCoords } from '@/services/campusData';

export function LocationDetailsSlide() {
  const {
    activePanel,
    selectedLocation,
    selectedGroup,
    detailsState,
    setDetailsState,
    closeDetails,
    showLocationDetails,
    startDirectionsTo,
    openShareModal,
    addRouteStop,
    showToast,
  } = useCampusApp();

  const isOpen = activePanel === 'details-panel' && Boolean(selectedLocation || selectedGroup);
  const title = selectedLocation?.name || selectedGroup?.name || 'Location Details';
  const subtitle = selectedLocation?.type || selectedGroup?.type || 'Campus Information';
  const desc = selectedLocation?.desc || selectedGroup?.desc || '';
  const facilities = selectedLocation?.facilities || [];
  const facilitiesSummary = facilities.length > 0 ? facilities.join(' • ') : desc || 'Campus Information';
  const heroImg = selectedLocation?.image || selectedGroup?.image || '';
  const members = selectedGroup ? getGroupMembers(selectedGroup) : [];

  const handleAddToRoute = () => {
    if (!selectedLocation) return;
    const coords = getLocationCoords(selectedLocation);
    if (!coords) return;
    const ok = addRouteStop({ id: selectedLocation.id, name: selectedLocation.name, coords });
    if (ok) showToast(`Added ${selectedLocation.name} as a stop`);
  };

  return (
    <div
      id="details-panel"
      className={`side-panel-drawer location-detail-slide${isOpen ? ' active' : ''}`}
      data-state={detailsState}
    >
      <div
        className="loc-slide-drag-handle"
        id="loc-slide-drag-handle"
        onClick={() => setDetailsState(detailsState === 'minimized' ? 'expanded' : 'minimized')}
      >
        <span className="loc-drag-bar"></span>
      </div>

      {/* 1. Minimized State View */}
      <div className="loc-slide-minimized-card" id="loc-slide-minimized-card">
        <div className="loc-min-header-row">
          <div className="loc-pin-icon-box">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
              <circle cx="12" cy="10" r="3"></circle>
            </svg>
          </div>
          <div className="loc-min-title-group" id="loc-min-click-expand" onClick={() => setDetailsState('expanded')}>
            <h3 className="loc-min-title" id="loc-min-title">{title}</h3>
            <div className="loc-min-subtitle" id="loc-min-subtitle">{subtitle}</div>
          </div>
          <button
            className="loc-min-expand-btn"
            id="loc-min-expand-btn"
            title="Expand Details"
            type="button"
            aria-label="Expand Details"
            onClick={() => setDetailsState('expanded')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="18 15 12 9 6 15"></polyline>
            </svg>
          </button>
        </div>

        <div className="loc-min-facilities-summary" id="loc-min-facilities-summary">
          {facilitiesSummary}
        </div>

        <div className="loc-min-actions-row">
          <button
            className="loc-min-btn-directions"
            id="loc-min-directions-btn"
            type="button"
            onClick={() => {
              if (selectedLocation) startDirectionsTo(selectedLocation);
              else if (selectedGroup?.centerCoords) startDirectionsTo({ id: selectedGroup.id, name: selectedGroup.name, coords: selectedGroup.centerCoords });
            }}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
              <polygon points="3 11 22 2 13 21 11 13 3 11"></polygon>
            </svg>
            <span>Directions</span>
          </button>
          <button
            className="loc-min-btn-share"
            id="loc-min-share-btn"
            type="button"
            onClick={() => selectedLocation && openShareModal(selectedLocation)}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="18" cy="5" r="3"></circle>
              <circle cx="6" cy="12" r="3"></circle>
              <circle cx="18" cy="19" r="3"></circle>
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>
              <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>
            </svg>
            <span>Share</span>
          </button>
        </div>
      </div>

      {/* 2. Expanded State View */}
      <div className="loc-slide-expanded-card" id="loc-slide-expanded-card">
        <div className="loc-exp-header-row">
          <div className="loc-pin-icon-box">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
              <circle cx="12" cy="10" r="3"></circle>
            </svg>
          </div>
          <div className="loc-exp-title-group">
            <h2 className="loc-exp-title">{selectedGroup ? 'Zone Details' : 'Location Details'}</h2>
            <div className="loc-exp-subtitle">{subtitle}</div>
          </div>
          <button
            className="loc-exp-close-btn panel-close-btn"
            id="loc-exp-close-btn"
            title="Close Details"
            type="button"
            aria-label="Close Details"
            onClick={closeDetails}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

        <div className="location-hero-banner" id="loc-hero-banner" style={heroImg ? undefined : { background: 'linear-gradient(135deg, #2373f4 0%, #0d2149 100%)' }}>
          {heroImg && <img id="detail-hero-img" className="location-hero-img" src={heroImg} alt="Location Banner" />}
          <div className="location-hero-overlay">
            <h3 id="detail-title" className="loc-title">{title}</h3>
            <span id="detail-floor" className="loc-floor-badge">
              {selectedLocation?.location_notation || selectedLocation?.floor || subtitle}
            </span>
          </div>
        </div>

        {facilities.length > 0 && (
          <div className="loc-facilities-section" id="loc-facilities-section">
            <div className="loc-facilities-label">KEY FACILITIES / DETAILS:</div>
            <div className="loc-facilities-chips" id="detail-facilities-chips">
              {facilities.map((f, i) => (
                <span key={i} className="loc-facility-chip">{f}</span>
              ))}
            </div>
          </div>
        )}

        <div className="loc-exp-actions-row">
          <button
            id="detail-get-directions-btn"
            className="loc-exp-btn-directions"
            type="button"
            onClick={() => {
              if (selectedLocation) startDirectionsTo(selectedLocation);
              else if (selectedGroup?.centerCoords) startDirectionsTo({ id: selectedGroup.id, name: selectedGroup.name, coords: selectedGroup.centerCoords });
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <polygon points="3 11 22 2 13 21 11 13 3 11"></polygon>
            </svg>
            <span>Directions</span>
          </button>
          <button
            id="detail-share-btn"
            className="loc-exp-btn-secondary"
            type="button"
            onClick={() => selectedLocation && openShareModal(selectedLocation)}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="18" cy="5" r="3"></circle>
              <circle cx="6" cy="12" r="3"></circle>
              <circle cx="18" cy="19" r="3"></circle>
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>
              <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>
            </svg>
            <span>Share</span>
          </button>
          <button
            id="detail-add-route-btn"
            className="loc-exp-btn-secondary loc-btn-add-route"
            type="button"
            onClick={handleAddToRoute}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="10" cy="7" r="3"></circle>
              <path d="M4 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2"></path>
              <line x1="19" y1="8" x2="19" y2="14"></line>
              <line x1="16" y1="11" x2="22" y2="11"></line>
            </svg>
            <span>Add to Route</span>
          </button>
        </div>

        <div className="loc-details-meta">
          <div className="meta-row">
            <span className="meta-label">Opening Hours</span>
            <span id="detail-hours" className="meta-value">{selectedLocation?.hours || '8:00 AM – 5:30 PM'}</span>
          </div>
          <div className="meta-row">
            <span className="meta-label">Contact</span>
            <span id="detail-phone" className="meta-value">N/A</span>
          </div>
        </div>

        {desc && (
          <div id="detail-desc" className="loc-detail-desc" style={{ display: 'block' }}>
            {desc}
          </div>
        )}

        {members.length > 0 && (
          <div id="detail-group-members" className="loc-group-members-container" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div className="loc-facilities-label">INCLUDED PLACES ({members.length})</div>
            {members.map((m) => (
              <button
                key={m.id}
                type="button"
                className="loc-exp-btn-secondary"
                style={{ justifyContent: 'space-between', width: '100%', padding: '10px 12px' }}
                onClick={() => showLocationDetails(m, true, 'minimized')}
              >
                <span>{m.name}</span>
                <span style={{ fontSize: '11px', opacity: 0.7 }}>{m.type || ''}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
