import React from 'react';

interface SidePanelDrawerProps {
  id: string;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  iconStyle?: React.CSSProperties;
  open: boolean;
  onClose: () => void;
  showDragHandle?: boolean;
  children: React.ReactNode;
}

export function SidePanelDrawer({
  id,
  title,
  subtitle,
  icon,
  iconStyle,
  open,
  onClose,
  showDragHandle = false,
  children,
}: SidePanelDrawerProps) {
  return (
    <div id={id} className={`side-panel-drawer${open ? ' active' : ''}`}>
      {showDragHandle && <div className="mobile-sheet-drag-handle"></div>}
      <div className="panel-header">
        <div className="panel-title-wrapper">
          <div className="panel-header-icon" style={iconStyle}>
            {icon}
          </div>
          <div>
            <div className="panel-title-text">{title}</div>
            {subtitle && <div className="panel-subtitle-text">{subtitle}</div>}
          </div>
        </div>
        <button type="button" className="panel-close-btn" title="Close Panel" onClick={onClose}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
      <div className="panel-content">{children}</div>
    </div>
  );
}
