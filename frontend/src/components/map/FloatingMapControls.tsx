import { Layers, LocateFixed, MessageSquare, Minus, Plus } from 'lucide-react';
import { useCampusApp } from '@/context/CampusAppContext';

export function FloatingMapControls() {
  const { mapEngineRef, toggleLayerMode, layerMode, compassBearing, toggleAssistant } = useCampusApp();

  const btnCls =
    'w-10 h-10 rounded-full flex items-center justify-center bg-surface-glass backdrop-blur-md border border-line-light text-ink-primary shadow-md hover:bg-pill transition-all active:scale-95';

  return (
    <div className="fixed right-3 md:right-5 bottom-[92px] md:bottom-6 z-20 flex flex-col gap-2">
      <button
        type="button"
        title={`Switch Map View (${layerMode})`}
        onClick={toggleLayerMode}
        className={`${btnCls} border-brand-primary/50`}
      >
        <Layers className="w-[18px] h-[18px]" />
      </button>

      <button
        type="button"
        title="My Location"
        onClick={() => mapEngineRef.current?.locateUser()}
        className={btnCls}
      >
        <LocateFixed className="w-[18px] h-[18px]" />
      </button>

      <button
        type="button"
        title="Reset Orientation to North"
        onClick={() => mapEngineRef.current?.resetNorth()}
        className={btnCls}
      >
        <div
          className="transition-transform duration-200"
          style={{ transform: `rotate(${-compassBearing}deg)` }}
        >
          <svg className="w-6 h-6" viewBox="0 0 36 36" fill="none">
            <polygon points="18,5 26,24 18,20 10,24" fill="#ef4444" stroke="#dc2626" strokeWidth="1.2" strokeLinejoin="round" />
            <polygon points="18,31 26,24 18,20 10,24" fill="#cbd5e1" />
            <circle cx="18" cy="20" r="2.5" fill="#1e293b" />
          </svg>
        </div>
      </button>

      <button type="button" title="Zoom In" onClick={() => mapEngineRef.current?.zoomIn()} className={btnCls}>
        <Plus className="w-[18px] h-[18px]" />
      </button>

      <button type="button" title="Zoom Out" onClick={() => mapEngineRef.current?.zoomOut()} className={btnCls}>
        <Minus className="w-[18px] h-[18px]" />
      </button>

      <button
        type="button"
        title="Campus AI Assistant"
        aria-label="Campus AI Assistant"
        onClick={toggleAssistant}
        className="relative w-11 h-11 rounded-full flex items-center justify-center text-white border border-white/50 shadow-lg hover:scale-105 active:scale-95 transition-transform"
        style={{ background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 50%, #4f46e5 100%)' }}
      >
        <MessageSquare className="w-5 h-5" />
        <span className="animate-sparkle-pulse absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-sky-400 border border-white" />
      </button>
    </div>
  );
}
