import { useCampusApp } from '@/context/CampusAppContext';
import { useAdminBlocks } from '@/context/AdminBlocksContext';
import { SidePanelDrawer } from '@/components/panels/SidePanelDrawer';

export function AlertsPanel() {
  const { activePanel, closePanels } = useCampusApp();
  const { blocks, focusBlock, isAdmin, openManageBlock } = useAdminBlocks();

  return (
    <SidePanelDrawer
      id="alerts-panel"
      title="Campus Status"
      subtitle="Real-time Road Updates & Reroutes"
      open={activePanel === 'alerts-panel'}
      onClose={closePanels}
      iconStyle={{ background: '#fee2e2', color: '#dc2626' }}
      icon={
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
          <line x1="12" y1="9" x2="12" y2="13"></line>
          <line x1="12" y1="17" x2="12.01" y2="17"></line>
        </svg>
      }
    >
      <div id="alerts-panel-blocks-container" className="panel-content-body">
        {blocks.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '28px 16px', color: 'var(--text-muted)', fontSize: '13px' }}>
            All campus roads and footpaths are open right now.
          </div>
        ) : (
          blocks.map((block) => (
            <div
              key={block.id}
              style={{
                padding: '12px 14px',
                borderRadius: '14px',
                border: '1px solid rgba(239,68,68,0.35)',
                background: 'var(--bg-card)',
                marginBottom: '10px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <strong style={{ fontSize: '13.5px', color: 'var(--text-primary)' }}>{block.name}</strong>
                <span className="badge badge-danger" style={{ fontSize: '10px' }}>Closed</span>
              </div>
              <div style={{ fontSize: '12px', color: '#dc2626', marginTop: '4px' }}>{block.reason}</div>
              {block.expiresAt && (
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                  Until: {new Date(block.expiresAt).toLocaleString()}
                </div>
              )}
              <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
                <button type="button" className="preset-pill-btn" onClick={() => focusBlock(block.id)}>
                  📍 Locate
                </button>
                {isAdmin && (
                  <button type="button" className="preset-pill-btn" onClick={() => openManageBlock(block)}>
                    Manage
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </SidePanelDrawer>
  );
}
