import { useEffect, useMemo, useRef, useState } from 'react';
import { useCampusApp } from '@/context/CampusAppContext';
import { useAdminBlocks } from '@/context/AdminBlocksContext';
import { searchCampus } from '@/services/campusData';

export function Topbar() {
  const {
    searchQuery,
    setSearchQuery,
    filters,
    openPanel,
    switchView,
    showLocationDetails,
    showGroupDetails,
    routePreviewOpen,
    activeNavRunning,
  } = useCampusApp();
  const { openAdminPortal, isAdmin, adminUsername } = useAdminBlocks();
  const adminTitle = isAdmin
    ? `Admin Portal (${adminUsername || 'Signed in'})`
    : 'Admin Portal';

  const [focused, setFocused] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const suggestions = useMemo(() => {
    if (!focused || !searchQuery.trim()) return [];
    return searchCampus(searchQuery, filters.category);
  }, [focused, searchQuery, filters.category]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setFocused(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  if (routePreviewOpen || activeNavRunning) return null;

  return (
    <header className="app-topbar">
      <div className="topbar-main-row">
        <div ref={wrapRef} className="search-container">
          <div className="search-input-wrapper">
            <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input
              id="global-search-input"
              className="search-input"
              type="search"
              name="campus_global_query"
              value={searchQuery}
              onFocus={() => setFocused(true)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by building, department, hostel, venue..."
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="search"
              data-lpignore="true"
              data-form-type="other"
            />
            <button
              id="search-clear-btn"
              type="button"
              className={`search-clear-btn${searchQuery ? ' visible' : ''}`}
              title="Clear"
              onClick={() => setSearchQuery('')}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
            <button
              id="search-filter-btn"
              type="button"
              className={`search-filter-btn${filters.category !== 'all' ? ' has-active-filter' : ''}`}
              title="Search Filters"
              onClick={() => openPanel('search-filter-panel')}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="4" y1="21" x2="4" y2="14"></line>
                <line x1="4" y1="10" x2="4" y2="3"></line>
                <line x1="12" y1="21" x2="12" y2="12"></line>
                <line x1="12" y1="8" x2="12" y2="3"></line>
                <line x1="20" y1="21" x2="20" y2="16"></line>
                <line x1="20" y1="12" x2="20" y2="3"></line>
                <line x1="1" y1="14" x2="7" y2="14"></line>
                <line x1="9" y1="8" x2="15" y2="8"></line>
                <line x1="17" y1="16" x2="23" y2="16"></line>
              </svg>
            </button>
          </div>

          <div
            id="search-suggestions"
            className={`search-suggestions-panel${focused && suggestions.length > 0 ? ' active' : ''}`}
          >
            {suggestions.map((item) => (
              <div
                key={`${item.kind}-${item.id}`}
                className="suggestion-item"
                onClick={() => {
                  setFocused(false);
                  setSearchQuery(item.name);
                  if (item.kind === 'group' && item.group) {
                    showGroupDetails(item.group);
                  } else if (item.location) {
                    showLocationDetails(item.location, true, 'minimized');
                  }
                }}
              >
                <div className="suggestion-icon">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                    <circle cx="12" cy="10" r="3"></circle>
                  </svg>
                </div>
                <div className="suggestion-info">
                  <span className="suggestion-title">{item.name}</span>
                  <span className="suggestion-sub">{item.subtitle}</span>
                </div>
                <span className="suggestion-type">{item.category}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="topbar-actions">
          <button
            id="desktop-admin-btn"
            type="button"
            className={`topbar-btn admin-btn${isAdmin ? ' admin-logged-in' : ''}`}
            title={adminTitle}
            aria-label={adminTitle}
            onClick={openAdminPortal}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
            </svg>
            <span className="admin-btn-label">Admin</span>
            {isAdmin && <span className="admin-status-dot" aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="topbar-btn"
            title="Settings & Preferences"
            onClick={() => switchView('settings')}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="3"></circle>
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
            </svg>
          </button>
          <div className="user-avatar-btn" title="Settings & Profile" onClick={() => switchView('settings')}>
            <div className="user-avatar-img">JD</div>
          </div>
        </div>
      </div>
    </header>
  );
}
