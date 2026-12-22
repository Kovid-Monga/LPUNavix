import { useCampusApp } from '@/context/CampusAppContext';
import { SidePanelDrawer } from '@/components/panels/SidePanelDrawer';

export function KartsPanel() {
  const { activePanel, closePanels, activeKarts, focusKart } = useCampusApp();

  return (
    <SidePanelDrawer
      id="karts-panel"
      title="Live Kart Tracking"
      open={activePanel === 'karts-panel'}
      onClose={closePanels}
      iconStyle={{ background: '#dcfce7', color: '#15803d' }}
      icon={
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="1" y="3" width="15" height="13"></rect>
          <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon>
          <circle cx="5.5" cy="18.5" r="2.5"></circle>
          <circle cx="18.5" cy="18.5" r="2.5"></circle>
        </svg>
      }
    >
      <div className="karts-header-badge" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span className="badge badge-live">Live</span>
        <span className="panel-subtitle-text">{activeKarts.length} Active Shuttles</span>
      </div>

      <div id="karts-list-container" className="karts-list">
        {activeKarts.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '24px 12px', color: 'var(--text-muted)', fontSize: '13px' }}>
            No live shuttles broadcasting GPS right now.
          </div>
        ) : (
          activeKarts.map((k) => (
            <div
              key={k.id}
              className="kart-card"
              onClick={() => focusKart(k)}
              style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px', borderRadius: '14px', border: '1px solid var(--border-light)', background: 'var(--bg-card)', marginBottom: '8px' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <img src="/kar.png" alt={k.id} style={{ width: '38px', height: '38px', objectFit: 'contain' }} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '13.5px', color: 'var(--text-primary)' }}>{k.id}</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    {k.timestamp ? new Date(k.timestamp).toLocaleTimeString() : 'Live'}
                  </div>
                </div>
              </div>
              <span className="badge badge-live">Track</span>
            </div>
          ))
        )}
      </div>
      <button type="button" className="btn-secondary" style={{ width: '100%', marginTop: '8px' }}>
        View All Stops
      </button>
    </SidePanelDrawer>
  );
}
