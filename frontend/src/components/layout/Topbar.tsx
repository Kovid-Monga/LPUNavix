import { useEffect, useMemo, useRef, useState } from 'react';
import { Layers, MapPin, Search, Settings, Shield, SlidersHorizontal, X } from 'lucide-react';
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
  const { openAdminPortal, isAdmin } = useAdminBlocks();

  const [focused, setFocused] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const suggestions = useMemo(() => {
    if (!focused && !searchQuery.trim()) return [];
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
    <header className="absolute top-[64px] md:top-4 left-3 right-3 md:left-5 md:right-5 z-20 pointer-events-none">
      <div className="flex items-center justify-between gap-3">
        <div ref={wrapRef} className="relative w-full md:max-w-[440px] pointer-events-auto">
          <div className="flex items-center gap-2 bg-surface-glass backdrop-blur-md border border-line-light rounded-2xl px-3.5 h-[48px] shadow-md focus-within:border-line-focus transition-colors">
            <Search className="w-[18px] h-[18px] text-ink-muted shrink-0" />
            <input
              id="global-search-input"
              type="search"
              value={searchQuery}
              onFocus={() => setFocused(true)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by building, department, hostel, venue..."
              autoComplete="off"
              className="flex-1 bg-transparent border-0 outline-none text-[13.5px] text-ink-primary placeholder:text-ink-muted"
            />
            {searchQuery && (
              <button
                type="button"
                title="Clear"
                onClick={() => setSearchQuery('')}
                className="w-7 h-7 rounded-full flex items-center justify-center text-ink-secondary hover:bg-pill"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              title="Search Filters"
              onClick={() => openPanel('search-filter-panel')}
              className="relative w-8 h-8 rounded-xl flex items-center justify-center text-ink-primary hover:bg-pill transition-colors"
            >
              <SlidersHorizontal className="w-[17px] h-[17px]" />
              {filters.category !== 'all' && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-brand-primary" />
              )}
            </button>
          </div>

          {focused && suggestions.length > 0 && (
            <div className="mt-2 max-h-[340px] overflow-y-auto glass-panel rounded-2xl p-1.5 animate-fade-in">
              {suggestions.map((item) => (
                <button
                  key={`${item.kind}-${item.id}`}
                  type="button"
                  onClick={() => {
                    setFocused(false);
                    setSearchQuery(item.name);
                    if (item.kind === 'group' && item.group) {
                      showGroupDetails(item.group);
                    } else if (item.location) {
                      showLocationDetails(item.location, true, 'minimized');
                    }
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-pill transition-colors"
                >
                  <div className="w-8 h-8 rounded-full bg-pill text-brand-primary flex items-center justify-center shrink-0">
                    {item.kind === 'group' ? <Layers className="w-4 h-4" /> : <MapPin className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-ink-primary truncate">{item.name}</div>
                    <div className="text-[11px] text-ink-secondary truncate">{item.subtitle}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="hidden md:flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={openAdminPortal}
            title="Admin Portal"
            className={`flex items-center gap-2 h-[44px] px-4 rounded-2xl text-[13px] font-semibold border shadow-md backdrop-blur-md transition-all ${
              isAdmin
                ? 'bg-emerald-600 text-white border-emerald-500'
                : 'bg-surface-glass text-ink-primary border-line-light hover:bg-pill'
            }`}
          >
            <Shield className="w-[17px] h-[17px]" />
            <span>{isAdmin ? 'Admin Active' : 'Admin'}</span>
          </button>
          <button
            type="button"
            onClick={() => switchView('settings')}
            title="Settings & Preferences"
            className="w-[44px] h-[44px] rounded-2xl flex items-center justify-center bg-surface-glass text-ink-primary border border-line-light shadow-md backdrop-blur-md hover:bg-pill transition-colors"
          >
            <Settings className="w-[18px] h-[18px]" />
          </button>
          <button
            type="button"
            onClick={() => switchView('settings')}
            title="Settings & Profile"
            className="w-[44px] h-[44px] rounded-2xl flex items-center justify-center bg-brand-primary text-ink-inverse font-bold text-[13px] shadow-md"
          >
            LP
          </button>
        </div>
      </div>
    </header>
  );
}
