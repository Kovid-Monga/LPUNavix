import { Settings, Shield } from 'lucide-react';
import { useCampusApp } from '@/context/CampusAppContext';
import { useAdminBlocks } from '@/context/AdminBlocksContext';

export function MobileHeader() {
  const { switchView } = useCampusApp();
  const { openAdminPortal, isAdmin } = useAdminBlocks();

  return (
    <header className="md:hidden fixed top-3 left-3 right-3 z-30 flex items-center justify-between pointer-events-none">
      <button
        type="button"
        onClick={() => switchView('home')}
        className="pointer-events-auto flex items-center gap-2.5 bg-surface-glass backdrop-blur-md border border-line-light rounded-full pl-2 pr-4 py-1.5 shadow-md"
      >
        <img src="/LPUNavix.png" alt="LPUNavix Logo" className="w-8 h-8 rounded-full object-contain" />
        <div className="text-left leading-tight">
          <div className="text-[14px] font-extrabold text-ink-primary">
            LPU<span className="text-brand-primary">Navix</span>
          </div>
          <div className="text-[9px] font-medium text-ink-secondary">Navigate. Explore. Connect.</div>
        </div>
      </button>

      <div className="pointer-events-auto flex items-center gap-2">
        <button
          type="button"
          onClick={openAdminPortal}
          title="Admin Portal"
          className={`w-10 h-10 rounded-full flex items-center justify-center border shadow-md backdrop-blur-md transition-colors ${
            isAdmin
              ? 'bg-emerald-500 text-white border-emerald-400'
              : 'bg-surface-glass text-ink-primary border-line-light'
          }`}
        >
          <Shield className="w-[18px] h-[18px]" />
        </button>
        <button
          type="button"
          onClick={() => switchView('settings')}
          title="Settings"
          className="w-10 h-10 rounded-full flex items-center justify-center bg-surface-glass text-ink-primary border border-line-light shadow-md backdrop-blur-md"
        >
          <Settings className="w-[18px] h-[18px]" />
        </button>
      </div>
    </header>
  );
}
