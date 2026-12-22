import {
  Bookmark,
  Compass,
  Home,
  Map as MapIcon,
  MessageSquare,
  Moon,
  Settings,
  Sun,
  TriangleAlert,
  Truck,
} from 'lucide-react';
import type { ActiveView } from '@/types/campus';
import { useCampusApp } from '@/context/CampusAppContext';
import { useTheme } from '@/context/ThemeContext';

const NAV_ITEMS: Array<{ view: ActiveView; label: string; title: string; Icon: typeof Home }> = [
  { view: 'home', label: 'Home', title: 'Home Dashboard', Icon: Home },
  { view: 'map', label: 'Map', title: 'Interactive Map', Icon: MapIcon },
  { view: 'directions', label: 'Directions', title: 'Walking Directions', Icon: Compass },
  { view: 'karts', label: 'Karts', title: 'Live Kart Tracking', Icon: Truck },
  { view: 'assistant', label: 'Assistant', title: 'Campus AI Assistant', Icon: MessageSquare },
  { view: 'alerts', label: 'Alerts', title: 'Campus Status & Reroutes', Icon: TriangleAlert },
  { view: 'saved', label: 'Saved', title: 'Saved Places', Icon: Bookmark },
  { view: 'settings', label: 'Settings', title: 'Settings & Preferences', Icon: Settings },
];

export function Sidebar() {
  const { activeView, switchView, assistantOpen } = useCampusApp();
  const { theme, toggleTheme } = useTheme();

  return (
    <aside className="hidden md:flex flex-col items-center w-[88px] shrink-0 h-screen bg-sidebar border-r border-line-light py-4 z-30 select-none">
      <button
        type="button"
        onClick={() => switchView('home')}
        className="flex flex-col items-center gap-1.5 mb-5 group"
        title="LPUNavix Home"
      >
        <img
          src="/LPUNavix.png"
          alt="LPUNavix Logo"
          className="w-11 h-11 rounded-xl object-contain shadow-sm group-hover:scale-105 transition-transform"
        />
        <span className="text-[10px] font-extrabold tracking-tight text-ink-primary">LPUNavix</span>
      </button>

      <nav className="flex-1 flex flex-col items-center gap-1.5 w-full px-2 overflow-y-auto">
        {NAV_ITEMS.map(({ view, label, title, Icon }) => {
          const isActive = view === 'assistant' ? assistantOpen : activeView === view && !assistantOpen;
          return (
            <button
              key={view}
              type="button"
              title={title}
              onClick={() => switchView(view)}
              className={`w-full flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl text-[10px] font-semibold transition-all ${
                isActive
                  ? 'bg-brand-primary text-ink-inverse shadow-[0_4px_12px_var(--color-primary-glow)]'
                  : 'text-ink-secondary hover:bg-pill hover:text-ink-primary'
              }`}
            >
              <Icon className="w-[19px] h-[19px]" strokeWidth={2} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      <div className="pt-3 border-t border-line-subtle w-full flex justify-center">
        <button
          type="button"
          onClick={toggleTheme}
          title="Toggle Light / Dark Mode"
          className="w-10 h-10 rounded-full flex items-center justify-center bg-pill text-ink-primary border border-line-light hover:bg-pill-hover transition-colors"
        >
          {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
        </button>
      </div>
    </aside>
  );
}
