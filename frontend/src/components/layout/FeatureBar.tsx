import { Compass, Heart, LocateFixed, MapPin, Truck } from 'lucide-react';
import { useCampusApp } from '@/context/CampusAppContext';

export function FeatureBar() {
  const { switchView, mapEngineRef, routePreviewOpen, activeNavRunning } = useCampusApp();

  if (routePreviewOpen || activeNavRunning) return null;

  return (
    <footer className="hidden xl:flex items-center justify-center gap-2.5 absolute bottom-4 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
      <button
        type="button"
        onClick={() => document.getElementById('global-search-input')?.focus()}
        className="pointer-events-auto flex items-center gap-2 glass-panel rounded-full px-3.5 py-1.5 hover:bg-pill transition-colors"
      >
        <MapPin className="w-4 h-4 text-brand-primary" />
        <span className="text-[11.5px] font-bold text-ink-primary">Find Anything</span>
      </button>
      <button
        type="button"
        onClick={() => switchView('directions')}
        className="pointer-events-auto flex items-center gap-2 glass-panel rounded-full px-3.5 py-1.5 hover:bg-pill transition-colors"
      >
        <Compass className="w-4 h-4 text-brand-primary" />
        <span className="text-[11.5px] font-bold text-ink-primary">Easy Navigation</span>
      </button>
      <button
        type="button"
        onClick={() => switchView('karts')}
        className="pointer-events-auto flex items-center gap-2 glass-panel rounded-full px-3.5 py-1.5 hover:bg-pill transition-colors"
      >
        <Truck className="w-4 h-4 text-brand-primary" />
        <span className="text-[11.5px] font-bold text-ink-primary">Live Tracking</span>
      </button>
      <button
        type="button"
        onClick={() => mapEngineRef.current?.locateUser()}
        className="pointer-events-auto flex items-center gap-2 glass-panel rounded-full px-3.5 py-1.5 hover:bg-pill transition-colors"
      >
        <LocateFixed className="w-4 h-4 text-brand-primary" />
        <span className="text-[11.5px] font-bold text-ink-primary">You Are Here</span>
      </button>
      <div className="flex items-center gap-2 glass-panel rounded-full px-3.5 py-1.5">
        <Heart className="w-4 h-4 text-red-500 fill-red-500" />
        <span className="text-[11.5px] font-bold text-ink-primary">Made for LPU</span>
      </div>
    </footer>
  );
}
