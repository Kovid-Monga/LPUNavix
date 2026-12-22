import { SlidersHorizontal } from 'lucide-react';
import { useCampusApp } from '@/context/CampusAppContext';
import { SidePanelDrawer } from '@/components/panels/SidePanelDrawer';

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'academics', label: 'Academics' },
  { id: 'hostels', label: 'Hostels' },
  { id: 'food', label: 'Food' },
  { id: 'offices', label: 'Offices' },
  { id: 'healthcare', label: 'Healthcare' },
  { id: 'sports', label: 'Sports' },
  { id: 'others', label: 'Others' },
];

export function SearchFilterPanel() {
  const { activePanel, closePanels, filters, setFilters } = useCampusApp();

  return (
    <SidePanelDrawer
      title="Search Filters"
      subtitle="Narrow down campus places"
      icon={<SlidersHorizontal className="w-[18px] h-[18px]" />}
      open={activePanel === 'search-filter-panel'}
      onClose={closePanels}
    >
      <div className="flex flex-col gap-4">
        <div>
          <div className="text-[11.5px] font-bold uppercase tracking-wide text-ink-muted mb-2">Category</div>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => {
              const active = filters.category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, category: cat.id }))}
                  className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold border transition-all ${
                    active
                      ? 'bg-brand-primary text-ink-inverse border-brand-primary'
                      : 'bg-card text-ink-primary border-line-light hover:bg-pill'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={closePanels}
          className="w-full py-2.5 rounded-xl bg-brand-primary text-ink-inverse font-semibold text-[13px]"
        >
          Apply Filters
        </button>
        <button
          type="button"
          onClick={() => setFilters({ category: 'all', types: [], maxDistance: 'any', openNow: false })}
          className="text-[12px] font-semibold text-ink-secondary hover:text-ink-primary"
        >
          Reset Filters
        </button>
      </div>
    </SidePanelDrawer>
  );
}
