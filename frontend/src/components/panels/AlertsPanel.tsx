import { LocateFixed, TriangleAlert } from 'lucide-react';
import { useCampusApp } from '@/context/CampusAppContext';
import { useAdminBlocks } from '@/context/AdminBlocksContext';
import { SidePanelDrawer } from '@/components/panels/SidePanelDrawer';

export function AlertsPanel() {
  const { activePanel, closePanels } = useCampusApp();
  const { blocks, focusBlock, isAdmin, openManageBlock } = useAdminBlocks();

  return (
    <SidePanelDrawer
      title="Campus Alerts & Closures"
      subtitle="Routes auto-avoid active closures"
      icon={<TriangleAlert className="w-[18px] h-[18px] text-amber-500" />}
      open={activePanel === 'alerts-panel'}
      onClose={closePanels}
    >
      {blocks.length === 0 ? (
        <div className="text-center py-10 px-4 bg-card border border-line-light rounded-2xl">
          <div className="text-[14px] font-bold text-emerald-600">All campus paths open</div>
          <p className="text-[12px] text-ink-secondary mt-1">
            No active road or footpath closures reported right now.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {blocks.map((block) => (
            <div key={block.id} className="p-3.5 bg-card border border-red-500/30 rounded-2xl flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[13.5px] font-bold text-ink-primary truncate">{block.name}</div>
                  <div className="text-[12px] text-red-500 font-medium mt-0.5">{block.reason}</div>
                </div>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-red-500/15 text-red-600 shrink-0">
                  Closed
                </span>
              </div>
              {block.expiresAt && (
                <div className="text-[11px] text-ink-muted">
                  Until: {new Date(block.expiresAt).toLocaleString()}
                </div>
              )}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => focusBlock(block.id)}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-pill text-ink-primary text-[12px] font-semibold hover:bg-pill-hover"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  <span>Locate</span>
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => openManageBlock(block)}
                    className="px-3 py-1.5 rounded-xl bg-red-500/10 text-red-600 text-[12px] font-semibold hover:bg-red-500/20"
                  >
                    Manage
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </SidePanelDrawer>
  );
}
