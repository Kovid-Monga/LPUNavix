import { useCallback, useEffect, useRef } from 'react';
import { useCampusApp } from '@/context/CampusAppContext';
import { getGroupMembers, getLocationCoords } from '@/services/campusData';

const MOBILE_BREAKPOINT = 768;
const MINIMIZED_VISIBLE_PX = 175;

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

  const panelRef = useRef<HTMLDivElement>(null);
  const minCardRef = useRef<HTMLDivElement>(null);
  const expCardRef = useRef<HTMLDivElement>(null);
  const dragDistanceRef = useRef(0);
  const detailsStateRef = useRef(detailsState);
  detailsStateRef.current = detailsState;
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;

  const clearInlineStyles = useCallback(() => {
    const panel = panelRef.current;
    const minCard = minCardRef.current;
    const expCard = expCardRef.current;
    if (panel) {
      panel.style.transition = '';
      panel.style.transform = '';
    }
    if (minCard) {
      minCard.style.transition = '';
      minCard.style.opacity = '';
      minCard.style.transform = '';
      minCard.style.pointerEvents = '';
    }
    if (expCard) {
      expCard.style.transition = '';
      expCard.style.opacity = '';
      expCard.style.transform = '';
      expCard.style.pointerEvents = '';
    }
  }, []);

  // Ensure no stale inline drag styles ever stick after state changes or viewport resize
  useEffect(() => {
    clearInlineStyles();
  }, [isOpen, detailsState, clearInlineStyles]);

  useEffect(() => {
    const onResize = () => clearInlineStyles();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, [clearInlineStyles]);

  // Smooth mobile touch swipe gestures (drag up to expand, drag down to minimize or close).
  // Window touchmove/touchend listeners are attached ONLY while a drag is actively in progress
  // so MapLibre panning/zooming incurs zero overhead when idle.
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    let activeDrag = false;
    let startY = 0;
    let currentY = 0;
    let startX = 0;
    let directionLocked: 'none' | 'vertical' | 'scroll' = 'none';
    let startTime = 0;
    let startTranslateY = 0;
    let collapsedOffset = 360;
    let startedInScrollableBody = false;

    const getCollapsedOffset = () => {
      const h = panel.offsetHeight || Math.round(window.innerHeight * 0.82);
      return Math.max(160, h - MINIMIZED_VISIBLE_PX);
    };

    const cleanupDragListeners = () => {
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!activeDrag || !e.touches || !e.touches[0]) return;
      const touch = e.touches[0];
      const deltaY = touch.clientY - startY;
      const deltaX = touch.clientX - startX;
      currentY = touch.clientY;
      dragDistanceRef.current = deltaY;

      // Wait briefly to decide between horizontal tap/gesture vs vertical drag
      if (directionLocked === 'none') {
        if (Math.abs(deltaX) > 10 && Math.abs(deltaX) > Math.abs(deltaY)) {
          directionLocked = 'scroll';
          activeDrag = false;
          cleanupDragListeners();
          return;
        }
        if (Math.abs(deltaY) < 6) return;

        const isExp = detailsStateRef.current === 'expanded';
        const expCard = expCardRef.current;
        // Inside expanded scrollable content, allow normal scrolling unless pulling down from top
        if (isExp && startedInScrollableBody && expCard) {
          if (deltaY < 0 || expCard.scrollTop > 1) {
            directionLocked = 'scroll';
            activeDrag = false;
            cleanupDragListeners();
            return;
          }
        }
        directionLocked = 'vertical';
      }

      if (directionLocked !== 'vertical') return;

      let newTranslateY = startTranslateY + deltaY;
      // Gentle rubber-band resistance above expanded position
      if (newTranslateY < 0) {
        newTranslateY = newTranslateY * 0.25;
      }

      const panelHeight = panel.offsetHeight || window.innerHeight * 0.82;
      if (newTranslateY > panelHeight) {
        newTranslateY = panelHeight;
      }

      panel.style.transition = 'none';
      panel.style.transform = `translateY(${Math.round(newTranslateY)}px)`;

      // Cross-fade minimized and expanded cards smoothly with drag progress
      const progress = Math.min(1, Math.max(0, 1 - newTranslateY / collapsedOffset));
      const minCard = minCardRef.current;
      const expCard = expCardRef.current;
      if (minCard) {
        minCard.style.transition = 'none';
        minCard.style.opacity = String(Math.max(0, 1 - progress * 2.2));
        minCard.style.transform = `translateY(${progress * -14}px)`;
        minCard.style.pointerEvents = progress > 0.5 ? 'none' : 'auto';
      }
      if (expCard) {
        expCard.style.transition = 'none';
        expCard.style.opacity = String(Math.min(1, Math.max(0, (progress - 0.2) * 1.25)));
        expCard.style.transform = `translateY(${(1 - progress) * 16}px)`;
        expCard.style.pointerEvents = progress > 0.5 ? 'auto' : 'none';
      }

      if (e.cancelable) {
        e.preventDefault();
      }
    };

    const onTouchEnd = () => {
      cleanupDragListeners();
      if (!activeDrag) return;
      activeDrag = false;

      if (directionLocked !== 'vertical') {
        clearInlineStyles();
        return;
      }

      const deltaY = currentY - startY;
      const elapsed = Math.max(1, Date.now() - startTime);
      const velocityY = deltaY / elapsed; // px/ms
      const isExp = detailsStateRef.current === 'expanded';

      // Clear inline styles so CSS classes drive the smooth snap transition cleanly
      clearInlineStyles();

      if (!isExp) {
        if (deltaY < -35 || velocityY < -0.3) {
          setDetailsState('expanded');
        } else if (deltaY > 65 || velocityY > 0.35) {
          closeDetails();
        } else {
          setDetailsState('minimized');
        }
      } else {
        if (deltaY > collapsedOffset * 0.72 || (velocityY > 0.9 && deltaY > 90)) {
          closeDetails();
        } else if (deltaY > 55 || velocityY > 0.3) {
          setDetailsState('minimized');
        } else {
          setDetailsState('expanded');
        }
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (window.innerWidth > MOBILE_BREAKPOINT) return;
      if (!isOpenRef.current) return;
      if (!e.touches || !e.touches[0]) return;

      const target = e.target as HTMLElement | null;
      if (!target) return;

      // Never intercept taps on interactive controls
      if (target.closest('button, a, input, select, textarea, .loc-facility-chip')) {
        return;
      }

      const isExp = detailsStateRef.current === 'expanded';
      const expCard = expCardRef.current;
      const inHandleOrHeader = Boolean(
        target.closest('#loc-slide-drag-handle, .loc-exp-header-row, #loc-hero-banner'),
      );
      startedInScrollableBody = Boolean(isExp && expCard && expCard.contains(target) && !inHandleOrHeader);

      if (startedInScrollableBody && expCard && expCard.scrollTop > 1) {
        return;
      }

      startY = e.touches[0].clientY;
      currentY = startY;
      startX = e.touches[0].clientX;
      startTime = Date.now();
      dragDistanceRef.current = 0;
      directionLocked = 'none';
      collapsedOffset = getCollapsedOffset();
      startTranslateY = isExp ? 0 : collapsedOffset;
      activeDrag = true;

      window.addEventListener('touchmove', onTouchMove, { passive: false });
      window.addEventListener('touchend', onTouchEnd, { passive: true });
      window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    };

    panel.addEventListener('touchstart', onTouchStart, { passive: true });
    return () => {
      panel.removeEventListener('touchstart', onTouchStart);
      cleanupDragListeners();
      clearInlineStyles();
    };
  }, [clearInlineStyles, closeDetails, setDetailsState]);

  const handleAddToRoute = () => {
    if (!selectedLocation) return;
    const coords = getLocationCoords(selectedLocation);
    if (!coords) return;
    const ok = addRouteStop({ id: selectedLocation.id, name: selectedLocation.name, coords });
    if (ok) showToast(`Added ${selectedLocation.name} as a stop`);
  };

  return (
    <div
      ref={panelRef}
      id="details-panel"
      className={`side-panel-drawer location-detail-slide${isOpen ? ` active ${detailsState}` : ''}`}
      data-state={detailsState}
    >
      <div
        className="loc-slide-drag-handle"
        id="loc-slide-drag-handle"
        onClick={() => {
          if (Math.abs(dragDistanceRef.current) > 10) {
            dragDistanceRef.current = 0;
            return;
          }
          setDetailsState(detailsState === 'minimized' ? 'expanded' : 'minimized');
        }}
      >
        <span className="loc-drag-bar"></span>
      </div>

      {/* 1. Minimized State View */}
      <div ref={minCardRef} className="loc-slide-minimized-card" id="loc-slide-minimized-card">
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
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
            <button
              className="loc-min-expand-btn"
              id="loc-min-close-btn"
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
      <div ref={expCardRef} className="loc-slide-expanded-card" id="loc-slide-expanded-card">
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
