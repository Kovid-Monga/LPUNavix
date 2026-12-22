import { useCampusApp } from '@/context/CampusAppContext';

export function Toast() {
  const { toast } = useCampusApp();
  if (!toast) return null;

  return (
    <div className="fixed bottom-[96px] md:bottom-6 left-1/2 -translate-x-1/2 z-[60] bg-slate-900 text-white text-[12.5px] font-semibold px-4 py-2.5 rounded-full shadow-xl border border-white/15 animate-fade-in pointer-events-none">
      {toast.message}
    </div>
  );
}
