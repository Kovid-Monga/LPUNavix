import { useEffect, useRef } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { CampusMapEngine } from '@/engines/mapEngine';
import { KartTracker } from '@/engines/kartTracker';
import { useCampusApp } from '@/context/CampusAppContext';
import { useAdminBlocks } from '@/context/AdminBlocksContext';
import { useTheme } from '@/context/ThemeContext';
import type { LatLng } from '@/types/campus';

export function CampusMapView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const {
    mapEngineRef,
    kartTrackerRef,
    showLocationDetails,
    showGroupDetails,
    closeDetails,
    setCompassBearing,
  } = useCampusApp();
  const { blocks, plottingMode, beginBlockFromMapClick, openManageBlock } = useAdminBlocks();
  const { theme } = useTheme();

  const plottingRef = useRef(plottingMode);
  const blocksRef = useRef(blocks);
  plottingRef.current = plottingMode;
  blocksRef.current = blocks;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const kartTracker = new KartTracker();
    const engine = new CampusMapEngine({
      onSelectLocation: (loc) => showLocationDetails(loc, false, 'minimized'),
      onSelectGroup: (group) => showGroupDetails(group),
      onMapBackgroundClick: () => closeDetails(),
      onHazardClick: (blockId) => {
        const found = blocksRef.current.find((b) => b.id === blockId);
        if (found) openManageBlock(found);
      },
      onNetworkFeatureClick: (event, featureType) => {
        if (!plottingRef.current) return false;
        const clickCoord: LatLng = [event.lngLat.lat, event.lngLat.lng];
        const nearest = engine.roadGraph.findNearestSegment(clickCoord);
        if (!nearest) return false;
        const seg = nearest.segment;
        // Auto-landmark naming matching js/admin_blocks.js getNearestLandmarkName
        let nearestLandmark: string | null = null;
        let bestDist = Infinity;
        for (const loc of (window.getAllCampusLocations?.() || window.CAMPUS_LOCATIONS || [])) {
          const llat = typeof loc.lat === 'number' ? loc.lat : loc.coords?.[0];
          const llng = typeof loc.lng === 'number' ? loc.lng : loc.coords?.[1];
          if (typeof llat !== 'number' || typeof llng !== 'number' || !loc.name) continue;
          const d = Math.hypot(llat - nearest.projected[0], llng - nearest.projected[1]);
          if (d < bestDist) { bestDist = d; nearestLandmark = loc.name; }
        }
        const autoName = seg.name || (nearestLandmark ? `${featureType} near ${nearestLandmark}` : `${featureType} section`);
        beginBlockFromMapClick({
          name: autoName,
          type: 'segment',
          refId: seg.segId,
          wayId: seg.wayId,
          coords: [seg.p1, seg.p2],
          markerCoord: nearest.projected,
        });
        return true;
      },
    });

    engine.currentTheme = theme;
    engine.init(el);
    if (engine.map) {
      kartTracker.attach(engine.map, (k) => kartTracker.focusKart(k));
    }

    mapEngineRef.current = engine;
    kartTrackerRef.current = kartTracker;

    return () => {
      kartTracker.destroy();
      engine.destroy();
      mapEngineRef.current = null;
      kartTrackerRef.current = null;
    };
  }, []);

  useEffect(() => {
    mapEngineRef.current?.setTheme(theme);
  }, [theme, mapEngineRef]);

  useEffect(() => {
    mapEngineRef.current?.updateHazardBlocks(blocks);
  }, [blocks, mapEngineRef]);

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} id="map" className="w-full h-full" />
      {plottingMode && (
        <div className="absolute top-[124px] md:top-[76px] left-1/2 -translate-x-1/2 z-30 bg-red-600 text-white text-[12px] font-bold px-4 py-2 rounded-full shadow-lg pointer-events-none">
          Plotting Mode Active — Click any road or footpath to block it
        </div>
      )}
    </div>
  );
}
