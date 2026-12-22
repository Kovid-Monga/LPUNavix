import { Sun } from 'lucide-react';

export function WeatherWidget() {
  return (
    <div className="hidden lg:flex items-center gap-2.5 absolute top-[76px] right-5 z-10 glass-panel rounded-2xl px-3.5 py-2 pointer-events-none select-none">
      <Sun className="w-5 h-5 text-amber-500 shrink-0" />
      <div className="leading-tight">
        <div className="text-[14px] font-extrabold text-ink-primary">28°C</div>
        <div className="text-[11px] font-medium text-ink-secondary">Mostly sunshine</div>
      </div>
    </div>
  );
}
