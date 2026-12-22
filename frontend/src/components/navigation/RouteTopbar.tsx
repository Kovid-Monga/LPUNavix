import { ArrowUpDown, MoreVertical, Share2, X } from 'lucide-react';
import { useState } from 'react';
import { useCampusApp } from '@/context/CampusAppContext';

export function RouteTopbar() {
  const { routePreviewOpen, routeOrigin, routeDest, routeStops, swapRouteEndpoints, clearRoute, openShareModal } =
    useCampusApp();
  const [menuOpen, setMenuOpen] = useState(false);

  if (!routePreviewOpen) return null;

  return (
    <div className="fixed top-3 left-3 right-3 md:left-1/2 md:-translate-x-1/2 md:w-[440px] z-40 glass-panel rounded-2xl p-3">
      <div className="flex items-center gap-2.5">
        <span className="w-3 h-3 rounded-full border-2 border-brand-primary bg-white shrink-0" />
        <div className="flex-1 text-[13px] font-semibold text-ink-primary truncate bg-app border border-line-light rounded-xl px-3 py-1.5">
          {routeOrigin?.name || 'Your location'}
        </div>
        <button
          type="button"
          onClick={() => setMenuOpen((m) => !m)}
          className="w-8 h-8 rounded-full flex items-center justify-center text-ink-primary hover:bg-pill"
        >
          <MoreVertical className="w-4 h-4" />
        </button>
      </div>

      {routeStops.length > 0 && (
        <div className="pl-5 py-1 flex flex-col gap-1">
          {routeStops.map((s, i) => (
            <div key={i} className="text-[11.5px] font-medium text-amber-600 truncate">
              • Stop {i + 1}: {s.name || 'Unnamed stop'}
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2.5 mt-2">
        <span className="w-3 h-3 rounded-full bg-red-500 shrink-0" />
        <div className="flex-1 text-[13px] font-semibold text-ink-primary truncate bg-app border border-line-light rounded-xl px-3 py-1.5">
          {routeDest?.name || 'Destination'}
        </div>
        <button
          type="button"
          onClick={swapRouteEndpoints}
          title="Swap"
          className="w-8 h-8 rounded-full flex items-center justify-center text-ink-primary hover:bg-pill"
        >
          <ArrowUpDown className="w-4 h-4" />
        </button>
      </div>

      {menuOpen && (
        <div className="absolute right-3 top-12 glass-panel rounded-xl p-1.5 w-[170px] z-50 flex flex-col">
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              swapRouteEndpoints();
            }}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-[12.5px] font-semibold text-ink-primary hover:bg-pill text-left"
          >
            <ArrowUpDown className="w-3.5 h-3.5" /> Reverse Route
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              if (routeDest) openShareModal({ id: routeDest.id || routeDest.name, name: routeDest.name, coords: routeDest.coords });
            }}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-[12.5px] font-semibold text-ink-primary hover:bg-pill text-left"
          >
            <Share2 className="w-3.5 h-3.5" /> Share Route
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              clearRoute();
            }}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-[12.5px] font-semibold text-red-500 hover:bg-red-500/10 text-left"
          >
            <X className="w-3.5 h-3.5" /> Clear Route
          </button>
        </div>
      )}
    </div>
  );
}
