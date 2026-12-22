import { X } from 'lucide-react';
import { useCampusApp } from '@/context/CampusAppContext';
import { formatDistance } from '@/engines/roadGraph';

export function ActiveNavBar() {
  const { activeNavRunning, activeRoute, routeDest, endActiveNavigation } = useCampusApp();

  if (!activeNavRunning || !activeRoute) return null;

  return (
    <div className="fixed bottom-4 left-3 right-3 md:left-1/2 md:-translate-x-1/2 md:w-[440px] z-40 bg-surface border border-line-light rounded-3xl px-4 py-3 shadow-xl flex items-center justify-between gap-3">
      <div>
        <div className="text-[20px] font-extrabold text-emerald-600 leading-tight">
          {activeRoute.durationMin} min{' '}
          <span className="text-[13px] font-semibold text-ink-secondary">({formatDistance(activeRoute.distanceM)})</span>
        </div>
        <div className="text-[12px] font-medium text-ink-secondary truncate max-w-[260px]">
          Heading to {routeDest?.name || 'Destination'}
        </div>
      </div>
      <button
        type="button"
        onClick={endActiveNavigation}
        className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-red-500 text-white font-bold text-[12.5px] hover:bg-red-600"
      >
        <X className="w-4 h-4" />
        <span>Exit</span>
      </button>
    </div>
  );
}
