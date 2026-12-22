import { LocateFixed, Truck } from 'lucide-react';
import { useCampusApp } from '@/context/CampusAppContext';
import { SidePanelDrawer } from '@/components/panels/SidePanelDrawer';

export function KartsPanel() {
  const { activePanel, closePanels, activeKarts, focusKart } = useCampusApp();

  return (
    <SidePanelDrawer
      title="Live Campus Karts"
      subtitle="Real-time shuttle tracking"
      icon={<Truck className="w-[18px] h-[18px]" />}
      open={activePanel === 'karts-panel'}
      onClose={closePanels}
    >
      <div className="flex items-center justify-between mb-3">
        <span className="badge-live-dot inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold">
          {activeKarts.length} Active
        </span>
        <span className="text-[11px] text-ink-muted">Updates every 3.5s</span>
      </div>

      {activeKarts.length === 0 ? (
        <div className="text-center py-10 px-4 bg-card border border-line-light rounded-2xl">
          <Truck className="w-8 h-8 mx-auto mb-2 text-ink-muted" />
          <div className="text-[13.5px] font-bold text-ink-primary">No live karts right now</div>
          <p className="text-[12px] text-ink-secondary mt-1">
            When campus shuttle drivers broadcast GPS updates, they appear here and glide smoothly on the map.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {activeKarts.map((kart) => (
            <div
              key={kart.id}
              className="flex items-center justify-between gap-3 p-3 bg-card border border-line-light rounded-2xl"
            >
              <div className="flex items-center gap-3 min-w-0">
                <img src="/kar.png" alt={kart.id} className="w-10 h-10 object-contain shrink-0" />
                <div className="min-w-0">
                  <div className="text-[13.5px] font-bold text-ink-primary truncate">{kart.id}</div>
                  <div className="text-[11px] text-ink-secondary">
                    {kart.timestamp ? new Date(kart.timestamp).toLocaleTimeString() : 'Live'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => focusKart(kart)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-pill text-ink-primary text-[12px] font-semibold hover:bg-pill-hover"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>Track</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </SidePanelDrawer>
  );
}
