import { Layers, Moon, Settings, Sun, VolumeX } from 'lucide-react';
import { useCampusApp } from '@/context/CampusAppContext';
import { useTheme } from '@/context/ThemeContext';
import { SidePanelDrawer } from '@/components/panels/SidePanelDrawer';

export function SettingsPanel() {
  const { activePanel, closePanels, layerMode, toggleLayerMode } = useCampusApp();
  const { theme, toggleTheme } = useTheme();

  return (
    <SidePanelDrawer
      title="Settings & Preferences"
      subtitle="Customize your map experience"
      icon={<Settings className="w-[18px] h-[18px]" />}
      open={activePanel === 'settings-panel'}
      onClose={closePanels}
    >
      <div className="flex flex-col gap-3">
        <div className="p-3.5 bg-card border border-line-light rounded-2xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {theme === 'dark' ? <Moon className="w-4 h-4 text-brand-primary" /> : <Sun className="w-4 h-4 text-amber-500" />}
            <div>
              <div className="text-[13px] font-bold text-ink-primary">Appearance</div>
              <div className="text-[11px] text-ink-secondary">Current: {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="px-3 py-1.5 rounded-xl bg-pill text-ink-primary text-[12px] font-semibold hover:bg-pill-hover"
          >
            Toggle
          </button>
        </div>

        <div className="p-3.5 bg-card border border-line-light rounded-2xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Layers className="w-4 h-4 text-brand-primary" />
            <div>
              <div className="text-[13px] font-bold text-ink-primary">Switch Map View</div>
              <div className="text-[11px] text-ink-secondary capitalize">Active: {layerMode}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleLayerMode}
            className="px-3 py-1.5 rounded-xl bg-pill text-ink-primary text-[12px] font-semibold hover:bg-pill-hover"
          >
            Switch
          </button>
        </div>

        <div className="p-3.5 bg-card border border-line-light rounded-2xl flex items-center justify-between gap-3 opacity-80">
          <div className="flex items-center gap-2.5">
            <VolumeX className="w-4 h-4 text-ink-muted" />
            <div>
              <div className="text-[13px] font-bold text-ink-primary">Voice Guidance</div>
              <div className="text-[11px] text-ink-secondary">Disabled</div>
            </div>
          </div>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-pill text-ink-muted">Off</span>
        </div>

        <div className="p-4 bg-card border border-line-light rounded-2xl mt-2">
          <div className="text-[14px] font-extrabold text-ink-primary">About LPUNavix</div>
          <p className="text-[12px] text-ink-secondary mt-1">
            Interactive Campus Navigation, Live Shuttle Tracking & AI Campus Assistant for Lovely Professional University.
          </p>
          <div className="text-[11.5px] font-semibold text-brand-primary mt-2">Made By: Kovid Monga</div>
        </div>
      </div>
    </SidePanelDrawer>
  );
}
