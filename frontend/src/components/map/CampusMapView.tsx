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
      onBearingChange: (b) => setCompassBearing(b),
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
        beginBlockFromMapClick({
          name: seg.name || `${featureType} near ${seg.p1[0].toFixed(4)}, ${seg.p1[1].toFixed(4)}`,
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
