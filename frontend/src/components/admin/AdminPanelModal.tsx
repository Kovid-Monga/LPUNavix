import { useAdminBlocks } from '@/context/AdminBlocksContext';

export function AdminPanelModal() {
  const { panelModalOpen, closePanelModal, plottingMode, togglePlottingMode, logout, blocks, focusBlock, openManageBlock } =
    useAdminBlocks();

  return (
    <>
      <div
        id="admin-plot-floating-bar"
        className={`admin-plot-floating-bar${plottingMode ? ' active' : ''}`}
      >
        <span>🚧 <strong>Block Mode Active:</strong> Click any road or footpath on the map</span>
        <button className="admin-plot-bar-btn" type="button" onClick={togglePlottingMode}>
          Exit Mode
        </button>
      </div>

      <div id="admin-panel-modal" className="admin-modal-overlay" style={{ display: panelModalOpen ? 'flex' : 'none' }}>
        <div className="admin-modal-card" style={{ maxWidth: '500px' }}>
          <div className="admin-modal-header">
            <div>
              <div className="admin-modal-title">Campus Road Closures</div>
              <div className="admin-modal-subtitle">Plot closures on map or reopen pathways</div>
            </div>
            <button className="admin-modal-close" type="button" onClick={closePanelModal}>✕</button>
          </div>

          <div style={{ display: 'flex', gap: '10px', marginBottom: '16px' }}>
            <button className="admin-primary-btn" type="button" style={{ marginTop: 0, flex: 1 }} onClick={togglePlottingMode}>
              🚧 Add Road / Footpath Block
            </button>
            <button
              className="admin-danger-btn"
              type="button"
              style={{ background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1' }}
              onClick={logout}
            >
              Log Out
            </button>
          </div>

          <div style={{ fontSize: '13px', fontWeight: 700, color: '#334155', marginBottom: '8px' }}>
            Active Closures ({blocks.length})
          </div>
          <div id="admin-active-blocks-list" style={{ maxHeight: '260px', overflowY: 'auto' }}>
            {blocks.length === 0 ? (
              <div style={{ fontSize: '12.5px', color: '#64748b', padding: '12px', textAlign: 'center' }}>
                No active closures.
              </div>
            ) : (
              blocks.map((b) => (
                <div
                  key={b.id}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', padding: '10px', borderRadius: '10px', border: '1px solid #e2e8f0', marginBottom: '8px' }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '13px' }}>{b.name}</div>
                    <div style={{ fontSize: '12px', color: '#dc2626' }}>{b.reason}</div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button type="button" className="preset-pill-btn" onClick={() => { closePanelModal(); focusBlock(b.id); }}>
                      📍
                    </button>
                    <button type="button" className="preset-pill-btn" onClick={() => { closePanelModal(); openManageBlock(b); }}>
                      Manage
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </>
  );
}
