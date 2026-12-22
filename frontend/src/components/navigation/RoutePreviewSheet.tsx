import { Car, Footprints, Navigation, Plus, Share2, X } from 'lucide-react';
import { useCampusApp } from '@/context/CampusAppContext';
import { formatDistance } from '@/engines/roadGraph';

export function RoutePreviewSheet() {
  const {
    routePreviewOpen,
    activeRoute,
    routeMode,
    setRouteMode,
    startActiveNavigation,
    addRouteStop,
    routeDest,
    openShareModal,
    clearRoute,
  } = useCampusApp();

  if (!routePreviewOpen || !activeRoute) return null;

  return (
    <div className="fixed bottom-3 left-3 right-3 md:left-1/2 md:-translate-x-1/2 md:w-[440px] z-40 glass-panel rounded-3xl p-4">
      <div className="w-10 h-1 bg-line-light rounded-full mx-auto mb-3" />

      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[16px] font-extrabold text-ink-primary">Your route</h3>
          <p className="text-[12px] text-ink-secondary">
            {activeRoute.isDetour ? 'Adjusted to avoid active closure' : 'Get to your destination easily'}
          </p>
        </div>
        <button
          type="button"
          onClick={clearRoute}
          className="w-8 h-8 rounded-full bg-pill flex items-center justify-center text-ink-primary hover:bg-pill-hover"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex gap-2 mt-3">
        <button
          type="button"
          onClick={() => setRouteMode('walking')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-2xl text-[12.5px] font-bold border transition-all ${
            routeMode === 'walking'
              ? 'bg-brand-primary text-ink-inverse border-brand-primary'
              : 'bg-card text-ink-primary border-line-light'
          }`}
        >
          <Footprints className="w-4 h-4" />
          <span>Walk</span>
        </button>
        <button
          type="button"
          onClick={() => setRouteMode('drive')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-2xl text-[12.5px] font-bold border transition-all ${
            routeMode === 'drive'
              ? 'bg-orange-500 text-white border-orange-500'
              : 'bg-card text-ink-primary border-line-light'
          }`}
        >
          <Car className="w-4 h-4" />
          <span>Kart</span>
        </button>
      </div>

      <div className="mt-3 flex items-baseline gap-2">
        <span className="text-[24px] font-extrabold text-ink-primary">{activeRoute.durationMin} min</span>
        <span className="text-[13px] font-semibold text-ink-secondary">({formatDistance(activeRoute.distanceM)})</span>
      </div>

      <div className="flex items-center gap-2 mt-3">
        <button
          type="button"
          onClick={startActiveNavigation}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-full bg-orange-500 text-white font-bold text-[13.5px] shadow-md hover:bg-orange-600"
        >
          <Navigation className="w-4 h-4" />
          <span>Start</span>
        </button>
        <button
          type="button"
          onClick={() => addRouteStop()}
          className="flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-pill border border-line-light text-ink-primary font-semibold text-[13px] hover:bg-pill-hover"
        >
          <Plus className="w-4 h-4" />
          <span>Add stop</span>
        </button>
        <button
          type="button"
          onClick={() => routeDest && openShareModal({ id: routeDest.id || routeDest.name, name: routeDest.name, coords: routeDest.coords })}
          className="w-10 h-10 rounded-full bg-pill border border-line-light flex items-center justify-center text-ink-primary hover:bg-pill-hover"
        >
          <Share2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
