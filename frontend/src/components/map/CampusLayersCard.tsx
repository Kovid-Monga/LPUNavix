import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useCampusApp } from '@/context/CampusAppContext';

export function CampusLayersCard() {
  const { showRoads, showFootpaths, showBoundary, setPathToggle, routePreviewOpen, activeNavRunning } =
    useCampusApp();
  const [collapsed, setCollapsed] = useState(false);

  if (routePreviewOpen || activeNavRunning) return null;

  return (
    <div className="hidden md:block absolute bottom-5 left-5 z-10 glass-panel rounded-2xl w-[205px] overflow-hidden">
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        className="w-full flex items-center justify-between px-3.5 py-2.5 text-[12.5px] font-bold text-ink-primary hover:bg-pill/60 transition-colors"
      >
        <span>Campus Layers</span>
        {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
      </button>

      {!collapsed && (
        <div className="px-3.5 pb-3 pt-1 flex flex-col gap-2 border-t border-line-subtle">
          <label className="flex items-center gap-2.5 text-[12px] font-medium text-ink-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={showRoads}
              onChange={(e) => setPathToggle('roads', e.target.checked)}
              className="accent-brand-primary"
            />
            <span className="w-5 h-2 rounded-sm bg-[#222d3d] border border-white/80 inline-block" />
            <span>Vehicle Roads</span>
          </label>
          <label className="flex items-center gap-2.5 text-[12px] font-medium text-ink-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={showFootpaths}
              onChange={(e) => setPathToggle('footpaths', e.target.checked)}
              className="accent-brand-primary"
            />
            <span className="w-5 h-2 rounded-sm bg-[#dfd7cc] border border-[#4a3f33] inline-block" />
            <span>Footpaths</span>
          </label>
          <label className="flex items-center gap-2.5 text-[12px] font-medium text-ink-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={showBoundary}
              onChange={(e) => setPathToggle('boundary', e.target.checked)}
              className="accent-brand-primary"
            />
            <span className="w-5 h-1 rounded-sm bg-[#86efac] border border-emerald-700/40 inline-block" />
            <span>Campus Boundary</span>
          </label>
        </div>
      )}
    </div>
  );
}
