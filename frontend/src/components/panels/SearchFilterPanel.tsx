import { useCampusApp } from '@/context/CampusAppContext';
import { SidePanelDrawer } from '@/components/panels/SidePanelDrawer';

const CATEGORIES = [
  { value: 'all', label: 'All' },
  { value: 'academics', label: 'Academics' },
  { value: 'hostels', label: 'Hostels' },
  { value: 'food', label: 'Food' },
  { value: 'parking', label: 'Parking' },
  { value: 'others', label: 'Others' },
];

const TYPES = [
  { value: 'all', label: 'All Types' },
  { value: 'building', label: 'Building' },
  { value: 'department', label: 'Department' },
  { value: 'venue', label: 'Venue' },
  { value: 'hostel', label: 'Hostel' },
  { value: 'lab', label: 'Lab' },
  { value: 'gate', label: 'Gate / Entry' },
];

const DISTANCES = [
  { value: 'far', label: 'Anywhere on Campus' },
  { value: 'nearby', label: 'Nearby (< 300m)' },
  { value: 'medium', label: 'Medium (< 1km)' },
];

const CheckIcon = () => (
  <span className="fc-check">
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
      <polyline points="20 6 9 17 4 12"></polyline>
    </svg>
  </span>
);

export function SearchFilterPanel() {
  const { activePanel, closePanels, filters, setFilters } = useCampusApp();

  return (
    <SidePanelDrawer
      id="search-filter-panel"
      title="Search Filters"
      subtitle="Narrow down campus locations"
      open={activePanel === 'search-filter-panel'}
      onClose={closePanels}
      showDragHandle
      iconStyle={{ background: '#eff6ff', color: '#2563eb' }}
      icon={
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="4" y1="21" x2="4" y2="14"></line><line x1="4" y1="10" x2="4" y2="3"></line>
          <line x1="12" y1="21" x2="12" y2="12"></line><line x1="12" y1="8" x2="12" y2="3"></line>
          <line x1="20" y1="21" x2="20" y2="16"></line><line x1="20" y1="12" x2="20" y2="3"></line>
          <line x1="1" y1="14" x2="7" y2="14"></line><line x1="9" y1="8" x2="15" y2="8"></line>
          <line x1="17" y1="16" x2="23" y2="16"></line>
        </svg>
      }
    >
      <div className="filter-section">
        <div className="filter-section-label">Category</div>
        <div className="filter-chip-group" id="filter-category-group">
          {CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              className={`filter-chip${filters.category === c.value ? ' active' : ''}`}
              onClick={() => setFilters((prev) => ({ ...prev, category: c.value }))}
            >
              <CheckIcon />
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="filter-section">
        <div className="filter-section-label">Type</div>
        <div className="filter-chip-group" id="filter-type-group">
          {TYPES.map((t) => {
            const active = t.value === 'all' ? filters.types.length === 0 : filters.types.includes(t.value);
            return (
              <button
                key={t.value}
                type="button"
                className={`filter-chip${active ? ' active' : ''}`}
                onClick={() =>
                  setFilters((prev) => ({
                    ...prev,
                    types: t.value === 'all' ? [] : prev.types.includes(t.value) ? prev.types.filter((x) => x !== t.value) : [...prev.types, t.value],
                  }))
                }
              >
                <CheckIcon />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="filter-section">
        <div className="filter-section-label">Distance</div>
        <div className="filter-chip-group" id="filter-distance-group">
          {DISTANCES.map((d) => (
            <button
              key={d.value}
              type="button"
              className={`filter-chip${(filters.maxDistance || 'far') === d.value ? ' active' : ''}`}
              onClick={() => setFilters((prev) => ({ ...prev, maxDistance: d.value }))}
            >
              <CheckIcon />
              {d.label}
            </button>
          ))}
        </div>
      </div>

      <div className="filter-section filter-availability-section">
        <div className="filter-section-label">Availability</div>
        <div className="filter-availability-options">
          <label className="filter-checkbox-option">
            <input
              type="checkbox"
              id="filter-open-now"
              checked={filters.openNow}
              onChange={(e) => setFilters((prev) => ({ ...prev, openNow: e.target.checked }))}
            />
            <span className="filter-checkbox-box"></span>
            <span className="filter-checkbox-icon">&#9675;</span>
            Open / Available Now
          </label>
          <label className="filter-checkbox-option">
            <input type="checkbox" id="filter-has-location" defaultChecked />
            <span className="filter-checkbox-box"></span>
            <span className="filter-checkbox-icon">&#9678;</span>
            Has Location on Map
          </label>
        </div>
      </div>

      <div className="filter-action-row">
        <button
          type="button"
          className="btn-secondary"
          id="filter-reset-btn"
          style={{ flex: 1 }}
          onClick={() => setFilters({ category: 'all', types: [], maxDistance: 'far', openNow: false })}
        >
          Reset
        </button>
        <button
          type="button"
          className="btn-primary"
          id="filter-apply-btn"
          style={{ flex: 2 }}
          onClick={closePanels}
        >
          Apply Filters
        </button>
      </div>
    </SidePanelDrawer>
  );
}
