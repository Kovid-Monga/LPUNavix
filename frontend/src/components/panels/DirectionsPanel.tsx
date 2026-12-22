import { useState } from 'react';
import { ArrowUpDown, Car, Compass, Footprints, Navigation, Plus, Trash2 } from 'lucide-react';
import { useCampusApp } from '@/context/CampusAppContext';
import { findLocationByIdOrName, getCampusCenter, getLocationCoords, searchCampus } from '@/services/campusData';
import { formatDistance } from '@/engines/roadGraph';
import { SidePanelDrawer } from '@/components/panels/SidePanelDrawer';

export function DirectionsPanel() {
  const {
    activePanel,
    closePanels,
    routeMode,
    setRouteMode,
    routeOrigin,
    setRouteOrigin,
    routeDest,
    setRouteDest,
    routeStops,
    addRouteStop,
    updateRouteStop,
    removeRouteStop,
    swapRouteEndpoints,
    activeRoute,
    startDirectionsTo,
    startActiveNavigation,
    clearRoute,
    mapEngineRef,
    showToast,
  } = useCampusApp();

  const [originText, setOriginText] = useState(routeOrigin?.name || 'Your location');
  const [destText, setDestText] = useState(routeDest?.name || '');

  const resolveInput = (val: string) => {
    const clean = val.trim();
    if (!clean) return null;
    if (clean.toLowerCase() === 'your location') {
      return {
        name: 'Your location',
        coords: mapEngineRef.current?.currentUserCoords || getCampusCenter(),
      };
    }
    const found = findLocationByIdOrName(clean);
    if (!found) return null;
    const coords = getLocationCoords(found);
    return coords ? { id: found.id, name: found.name, coords } : null;
  };

  const handleCalculate = () => {
    const orig = resolveInput(originText) || routeOrigin;
    const dst = resolveInput(destText) || routeDest;
    if (!orig || !dst) {
      showToast('Please choose valid starting and destination places.');
      return;
    }
    setRouteOrigin(orig);
    setRouteDest(dst);
    startDirectionsTo(dst, orig, routeStops);
  };

  const suggestions = (q: string) => (q.trim().length >= 1 ? searchCampus(q).slice(0, 5) : []);

  return (
    <SidePanelDrawer
      title="Campus Directions"
      subtitle="Walk or take a campus kart"
      icon={<Compass className="w-[18px] h-[18px]" />}
      open={activePanel === 'directions-panel'}
      onClose={closePanels}
    >
      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setRouteMode('walking')}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-[13px] font-semibold border transition-all ${
              routeMode === 'walking'
                ? 'bg-brand-primary text-ink-inverse border-brand-primary shadow-sm'
                : 'bg-pill text-ink-primary border-line-light'
            }`}
          >
            <Footprints className="w-4 h-4" />
            <span>Walk</span>
          </button>
          <button
            type="button"
            onClick={() => setRouteMode('drive')}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-[13px] font-semibold border transition-all ${
              routeMode === 'drive'
                ? 'bg-orange-500 text-white border-orange-500 shadow-sm'
                : 'bg-pill text-ink-primary border-line-light'
            }`}
          >
            <Car className="w-4 h-4" />
            <span>Kart</span>
          </button>
        </div>

        <div className="flex flex-col gap-2 bg-card border border-line-light rounded-2xl p-3">
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wide text-ink-muted">Start</label>
            <input
              list="dir-origin-list"
              value={originText}
              onChange={(e) => setOriginText(e.target.value)}
              placeholder="Your location or building..."
              className="mt-1 w-full bg-app border border-line-light rounded-xl px-3 py-2 text-[13px] text-ink-primary outline-none focus:border-line-focus"
            />
            <datalist id="dir-origin-list">
              <option value="Your location" />
              {suggestions(originText).map((s) => (
                <option key={s.id} value={s.name} />
              ))}
            </datalist>
          </div>

          {routeStops.map((stop, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                value={stop.name}
                onChange={(e) => {
                  const found = findLocationByIdOrName(e.target.value);
                  const coords = found ? getLocationCoords(found) : stop.coords;
                  updateRouteStop(idx, {
                    id: found?.id,
                    name: e.target.value,
                    coords: coords || getCampusCenter(),
                  });
                }}
                placeholder={`Stop ${idx + 1}...`}
                className="flex-1 bg-app border border-line-light rounded-xl px-3 py-2 text-[13px] text-ink-primary outline-none focus:border-line-focus"
              />
              <button
                type="button"
                onClick={() => removeRouteStop(idx)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-red-500 hover:bg-red-500/10"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wide text-ink-muted">Destination</label>
            <input
              list="dir-dest-list"
              value={destText}
              onChange={(e) => setDestText(e.target.value)}
              placeholder="Choose destination..."
              className="mt-1 w-full bg-app border border-line-light rounded-xl px-3 py-2 text-[13px] text-ink-primary outline-none focus:border-line-focus"
            />
            <datalist id="dir-dest-list">
              {suggestions(destText).map((s) => (
                <option key={s.id} value={s.name} />
              ))}
            </datalist>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleCalculate}
              className="flex-1 py-2.5 rounded-xl bg-brand-primary text-ink-inverse font-semibold text-[13px] hover:opacity-95 transition-opacity"
            >
              Find Route
            </button>
            <button
              type="button"
              onClick={() => {
                swapRouteEndpoints();
                const tmp = originText;
                setOriginText(destText);
                setDestText(tmp);
              }}
              title="Swap"
              className="w-10 h-10 rounded-xl bg-pill border border-line-light flex items-center justify-center text-ink-primary hover:bg-pill-hover"
            >
              <ArrowUpDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => addRouteStop()}
              title="Add stop (max 3)"
              className="w-10 h-10 rounded-xl bg-pill border border-line-light flex items-center justify-center text-ink-primary hover:bg-pill-hover"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {activeRoute && (
          <div className="bg-card border border-line-light rounded-2xl p-3.5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[20px] font-extrabold text-ink-primary leading-none">
                  {activeRoute.durationMin} min{' '}
                  <span className="text-[13px] font-semibold text-ink-secondary">
                    ({formatDistance(activeRoute.distanceM)})
                  </span>
                </div>
                {activeRoute.isDetour && (
                  <div className="mt-1 text-[11px] font-semibold text-amber-600">
                    Detour applied to avoid road closure
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={startActiveNavigation}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-500 text-white text-[12.5px] font-bold shadow-sm hover:bg-orange-600"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Start</span>
              </button>
            </div>

            <div className="flex flex-col gap-2 border-t border-line-subtle pt-2.5">
              {activeRoute.steps.map((s, idx) => (
                <div key={idx} className="flex items-start justify-between gap-2 text-[12.5px]">
                  <span className="text-ink-primary font-medium">{s.instruction}</span>
                  {s.distanceM > 0 && (
                    <span className="text-ink-muted font-semibold shrink-0">{formatDistance(s.distanceM)}</span>
                  )}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={clearRoute}
              className="text-[12px] font-semibold text-red-500 hover:underline self-end"
            >
              Clear Route
            </button>
          </div>
        )}
      </div>
    </SidePanelDrawer>
  );
}
