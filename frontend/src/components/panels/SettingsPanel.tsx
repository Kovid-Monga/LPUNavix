import { useCampusApp } from '@/context/CampusAppContext';
import { useTheme } from '@/context/ThemeContext';
import { SidePanelDrawer } from '@/components/panels/SidePanelDrawer';

export function SettingsPanel() {
  const { activePanel, closePanels, toggleLayerMode } = useCampusApp();
  const { toggleTheme } = useTheme();

  return (
    <SidePanelDrawer
      id="settings-panel"
      title="Settings"
      subtitle="Preferences & Map Options"
      open={activePanel === 'settings-panel'}
      onClose={closePanels}
      showDragHandle
      iconStyle={{ background: 'var(--bg-pill)', color: 'var(--text-primary)' }}
      icon={
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="3"></circle>
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
        </svg>
      }
    >
      <div style={{ fontWeight: 800, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: '-6px' }}>
        General
      </div>
      <div className="loc-details-meta">
        <div className="meta-row">
          <span className="meta-label">Dark Mode</span>
          <button type="button" className="preset-pill-btn" onClick={toggleTheme}>
            Toggle Theme
          </button>
        </div>
        <div className="meta-row">
          <span className="meta-label">Map Satellite Layer</span>
          <button type="button" className="preset-pill-btn" onClick={toggleLayerMode}>
            Switch Map View
          </button>
        </div>
        <div className="meta-row">
          <span className="meta-label">Distance Units</span>
          <span className="meta-value">Metric (m, km)</span>
        </div>
      </div>

      <div style={{ fontWeight: 800, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: '-6px' }}>
        Navigation
      </div>
      <div className="loc-details-meta">
        <div className="meta-row">
          <span className="meta-label">Default Mode</span>
          <span className="meta-value">Walking</span>
        </div>
        <div className="meta-row">
          <span className="meta-label">Voice Guidance</span>
          <span className="badge" style={{ fontSize: '10px', background: '#e2e8f0', color: '#475569' }}>Disabled</span>
        </div>
        <div className="meta-row">
          <span className="meta-label">Campus Auto-Reroute</span>
          <span className="badge badge-live" style={{ fontSize: '10px' }}>Active</span>
        </div>
      </div>

      <div style={{ fontWeight: 800, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: '-6px' }}>
        About
      </div>
      <div className="loc-details-meta">
        <div className="meta-row">
          <span className="meta-label">Application</span>
          <span className="meta-value">LPUNavix</span>
        </div>
        <div className="meta-row">
          <span className="meta-label">Campus</span>
          <span className="meta-value">Lovely Professional University</span>
        </div>
        <div className="meta-row">
          <span className="meta-label">Made By</span>
          <span className="meta-value">Kovid Monga</span>
        </div>
      </div>
    </SidePanelDrawer>
  );
}
