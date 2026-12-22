import { LocateFixed, LogOut, MapPinOff, Shield, X } from 'lucide-react';
import { useAdminBlocks } from '@/context/AdminBlocksContext';

export function AdminPanelModal() {
  const {
    panelModalOpen,
    closePanelModal,
    adminUsername,
    plottingMode,
    togglePlottingMode,
    logout,
    blocks,
    focusBlock,
    openManageBlock,
  } = useAdminBlocks();

  if (!panelModalOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-[460px] max-h-[80vh] flex flex-col bg-surface border border-line-light rounded-3xl overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-line-light">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-emerald-600" />
            <div>
              <h2 className="text-[16px] font-extrabold text-ink-primary">Admin Portal</h2>
              <p className="text-[11px] text-ink-secondary">Signed in as {adminUsername || 'admin'}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={closePanelModal}
            className="w-8 h-8 rounded-full flex items-center justify-center text-ink-secondary hover:bg-pill"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlottingMode}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl font-bold text-[13px] transition-colors ${
                plottingMode
                  ? 'bg-red-600 text-white'
                  : 'bg-brand-primary text-ink-inverse'
              }`}
            >
              <MapPinOff className="w-4 h-4" />
              <span>{plottingMode ? 'Stop Plotting' : 'Block a Road / Footpath'}</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="px-3.5 py-2.5 rounded-xl bg-pill text-ink-primary text-[13px] font-semibold flex items-center gap-1.5 hover:bg-pill-hover"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout</span>
            </button>
          </div>

          <div>
            <div className="text-[11.5px] font-bold uppercase tracking-wide text-ink-muted mb-2">
              Active Closures ({blocks.length})
            </div>
            {blocks.length === 0 ? (
              <div className="text-[12.5px] text-ink-secondary bg-card border border-line-light rounded-xl p-4 text-center">
                No active closures.
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {blocks.map((b) => (
                  <div key={b.id} className="p-3 bg-card border border-line-light rounded-xl flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-ink-primary truncate">{b.name}</div>
                      <div className="text-[11.5px] text-red-500 truncate">{b.reason}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          closePanelModal();
                          focusBlock(b.id);
                        }}
                        className="p-1.5 rounded-lg bg-pill text-ink-primary hover:bg-pill-hover"
                        title="Locate"
                      >
                        <LocateFixed className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          closePanelModal();
                          openManageBlock(b);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-red-500/10 text-red-600 text-[11.5px] font-bold hover:bg-red-500/20"
                      >
                        Manage
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
