import React from 'react';
import { X } from 'lucide-react';

interface SidePanelDrawerProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

export function SidePanelDrawer({ title, subtitle, icon, open, onClose, children }: SidePanelDrawerProps) {
  if (!open) return null;

  return (
    <aside className="fixed md:absolute top-[60px] md:top-[76px] bottom-[80px] md:bottom-5 left-3 right-3 md:right-auto md:left-5 md:w-[390px] z-30 glass-panel rounded-3xl flex flex-col overflow-hidden animate-slide-in-left">
      <div className="flex items-center justify-between gap-3 px-4 py-3.5 bg-surface border-b border-line-light shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && (
            <div className="w-9 h-9 rounded-xl bg-pill text-brand-primary flex items-center justify-center shrink-0">
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold text-ink-primary truncate">{title}</h2>
            {subtitle && <p className="text-[11px] text-ink-secondary truncate">{subtitle}</p>}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Close"
          className="w-8 h-8 rounded-full flex items-center justify-center text-ink-secondary hover:bg-pill hover:text-ink-primary transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4">{children}</div>
    </aside>
  );
}
