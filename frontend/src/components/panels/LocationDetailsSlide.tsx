import { ChevronDown, ChevronUp, Clock, Layers, MapPin, Navigation, Share2, X } from 'lucide-react';
import { useCampusApp } from '@/context/CampusAppContext';
import { getGroupMembers } from '@/services/campusData';

export function LocationDetailsSlide() {
  const {
    activePanel,
    selectedLocation,
    selectedGroup,
    detailsState,
    setDetailsState,
    closeDetails,
    showLocationDetails,
    startDirectionsTo,
    openShareModal,
  } = useCampusApp();

  if (activePanel !== 'details-panel' || (!selectedLocation && !selectedGroup)) return null;

  const isExpanded = detailsState === 'expanded';
  const groupMembers = selectedGroup ? getGroupMembers(selectedGroup) : [];

  return (
    <aside
      className={`fixed md:absolute bottom-[78px] md:bottom-5 left-3 right-3 md:right-auto md:left-5 md:w-[390px] z-30 glass-panel rounded-3xl overflow-hidden transition-all duration-300 flex flex-col ${
        isExpanded ? 'max-h-[75vh] md:top-[76px] md:max-h-none' : 'max-h-[280px]'
      }`}
    >
      <div className="flex items-center justify-between px-4 pt-2.5 pb-1 shrink-0">
        <button
          type="button"
          onClick={() => setDetailsState(isExpanded ? 'minimized' : 'expanded')}
          className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-ink-muted hover:text-ink-primary"
        >
          {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          <span>{isExpanded ? 'Minimize' : 'Expand Details'}</span>
        </button>
        <button
          type="button"
          onClick={closeDetails}
          className="w-7 h-7 rounded-full flex items-center justify-center text-ink-secondary hover:bg-pill"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-4 pb-4 overflow-y-auto flex-1">
        {selectedLocation && (
          <div className="flex flex-col gap-3">
            <div>
              <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-pill text-brand-primary">
                {selectedLocation.type || selectedLocation.category || 'Campus Location'}
              </span>
              <h2 className="text-[18px] font-extrabold text-ink-primary mt-1.5 leading-snug">
                {selectedLocation.name}
              </h2>
              {selectedLocation.location_notation && (
                <div className="flex items-center gap-1.5 text-[12px] text-ink-secondary mt-1">
                  <MapPin className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                  <span>{selectedLocation.location_notation}</span>
                </div>
              )}
              {selectedLocation.hours && (
                <div className="flex items-center gap-1.5 text-[12px] text-ink-secondary mt-0.5">
                  <Clock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>{selectedLocation.hours}</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => startDirectionsTo(selectedLocation)}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-brand-primary text-ink-inverse font-semibold text-[13px] shadow-sm"
              >
                <Navigation className="w-4 h-4" />
                <span>Directions</span>
              </button>
              <button
                type="button"
                onClick={() => openShareModal(selectedLocation)}
                className="px-4 py-2.5 rounded-xl bg-pill border border-line-light text-ink-primary font-semibold text-[13px] flex items-center gap-1.5 hover:bg-pill-hover"
              >
                <Share2 className="w-4 h-4" />
                <span>Share</span>
              </button>
            </div>

            {isExpanded && (
              <div className="flex flex-col gap-2.5 pt-2 border-t border-line-subtle text-[13px] text-ink-secondary">
                {selectedLocation.desc && <p>{selectedLocation.desc}</p>}
                {selectedLocation.floor && (
                  <div>
                    <span className="font-bold text-ink-primary">Floor: </span>
                    {selectedLocation.floor}
                  </div>
                )}
                {selectedLocation.department_or_subject && (
                  <div>
                    <span className="font-bold text-ink-primary">Department: </span>
                    {selectedLocation.department_or_subject}
                  </div>
                )}
                {selectedLocation.facilities && selectedLocation.facilities.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedLocation.facilities.map((fac, i) => (
                      <span
                        key={i}
                        className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-pill text-ink-primary"
                      >
                        {fac}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {selectedGroup && (
          <div className="flex flex-col gap-3">
            <div>
              <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-pill text-brand-primary">
                <Layers className="w-3 h-3" /> {selectedGroup.type || 'Zone'}
              </span>
              <h2 className="text-[18px] font-extrabold text-ink-primary mt-1.5">{selectedGroup.name}</h2>
              {selectedGroup.desc && <p className="text-[12.5px] text-ink-secondary mt-1">{selectedGroup.desc}</p>}
            </div>

            {groupMembers.length > 0 && (
              <div className="flex flex-col gap-1.5 pt-2 border-t border-line-subtle">
                <div className="text-[11px] font-bold uppercase tracking-wide text-ink-muted">
                  Included Places ({groupMembers.length})
                </div>
                {groupMembers.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => showLocationDetails(member, true, 'minimized')}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-card border border-line-light text-left hover:bg-pill transition-colors"
                  >
                    <span className="text-[13px] font-semibold text-ink-primary">{member.name}</span>
                    <span className="text-[11px] text-ink-muted">{member.type || ''}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
