import { Compass, Map as MapIcon, Truck } from 'lucide-react';
import type { ActiveView } from '@/types/campus';
import { useCampusApp } from '@/context/CampusAppContext';

const ITEMS: Array<{ view: ActiveView; label: string; Icon: typeof MapIcon }> = [
  { view: 'map', label: 'Map', Icon: MapIcon },
  { view: 'directions', label: 'Directions', Icon: Compass },
  { view: 'karts', label: 'Karts', Icon: Truck },
];

export function MobileBottomNav() {
  const { activeView, switchView } = useCampusApp();

  return (
    <nav className="md:hidden fixed bottom-3 left-4 right-4 z-30 flex items-center justify-around bg-surface-glass backdrop-blur-md border border-line-light rounded-2xl py-2 px-3 shadow-lg">
      {ITEMS.map(({ view, label, Icon }) => {
        const active = activeView === view || (view === 'map' && activeView === 'home');
        return (
          <button
            key={view}
            type="button"
            onClick={() => switchView(view)}
            className={`relative flex flex-col items-center gap-0.5 px-5 py-1.5 rounded-xl text-[11px] font-semibold transition-all ${
              active ? 'text-brand-primary bg-pill' : 'text-ink-secondary'
            }`}
          >
            <Icon className="w-5 h-5" />
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
