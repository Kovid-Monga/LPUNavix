import maplibregl from 'maplibre-gl';
import type { KartStatus } from '@/types/campus';

const EMA_ALPHA = 0.25;
const MIN_MOVE_DEG = 0.00003;
const ANIM_DURATION_MS = 2500;

export class KartTracker {
  private map: maplibregl.Map | null = null;
  private markers = new Map<string, maplibregl.Marker>();
  private smoothed = new Map<string, { lat: number; lng: number }>();
  private rafHandles = new Map<string, number>();
  private onKartClick?: (kart: KartStatus) => void;

  attach(map: maplibregl.Map, onKartClick?: (kart: KartStatus) => void) {
    this.map = map;
    this.onKartClick = onKartClick;
  }

  private smooth(id: string, rawLat: number, rawLng: number): { lat: number; lng: number } {
    const prev = this.smoothed.get(id);
    if (!prev) {
      const init = { lat: rawLat, lng: rawLng };
      this.smoothed.set(id, init);
      return init;
    }
    const next = {
      lat: prev.lat + EMA_ALPHA * (rawLat - prev.lat),
      lng: prev.lng + EMA_ALPHA * (rawLng - prev.lng),
    };
    this.smoothed.set(id, next);
    return next;
  }

  private hasMoved(marker: maplibregl.Marker, lat: number, lng: number): boolean {
    const cur = marker.getLngLat();
    return Math.abs(cur.lat - lat) > MIN_MOVE_DEG || Math.abs(cur.lng - lng) > MIN_MOVE_DEG;
  }

  private animateMarker(id: string, toLat: number, toLng: number) {
    const marker = this.markers.get(id);
    if (!marker) return;

    const prevRaf = this.rafHandles.get(id);
    if (prevRaf) {
      cancelAnimationFrame(prevRaf);
      this.rafHandles.delete(id);
    }

    const from = marker.getLngLat();
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min((now - startTime) / ANIM_DURATION_MS, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      marker.setLngLat([from.lng + (toLng - from.lng) * ease, from.lat + (toLat - from.lat) * ease]);
      if (t < 1) {
        this.rafHandles.set(id, requestAnimationFrame(step));
      } else {
        this.rafHandles.delete(id);
      }
    };

    this.rafHandles.set(id, requestAnimationFrame(step));
  }

  update(activeKarts: KartStatus[]) {
    if (!this.map) return;
    const activeIds = new Set(activeKarts.map((k) => k.id));

    for (const k of activeKarts) {
      const { lat, lng } = this.smooth(k.id, k.lat, k.lng);
      const timeStr = k.timestamp ? new Date(k.timestamp).toLocaleTimeString() : 'Live';
      const popupHtml = `<b>${k.id}</b><br>Last update: ${timeStr}`;

      const existing = this.markers.get(k.id);
      if (existing) {
        if (this.hasMoved(existing, lat, lng)) {
          this.animateMarker(k.id, lat, lng);
        }
        existing.getPopup()?.setHTML(popupHtml);
      } else {
        const img = document.createElement('img');
        img.src = '/kar.png';
        img.alt = `${k.id} shuttle`;
        img.width = 56;
        img.height = 56;
        img.style.objectFit = 'contain';
        img.style.cursor = 'pointer';
        img.addEventListener('click', () => this.onKartClick?.(k));

        const marker = new maplibregl.Marker({ element: img, anchor: 'center' })
          .setLngLat([lng, lat])
          .setPopup(new maplibregl.Popup({ offset: 28 }).setHTML(popupHtml))
          .addTo(this.map);

        this.markers.set(k.id, marker);
      }
    }

    // Remove inactive karts
    for (const [id, marker] of this.markers.entries()) {
      if (!activeIds.has(id)) {
        const raf = this.rafHandles.get(id);
        if (raf) cancelAnimationFrame(raf);
        this.rafHandles.delete(id);
        marker.remove();
        this.markers.delete(id);
        this.smoothed.delete(id);
      }
    }
  }

  focusKart(kart: KartStatus) {
    if (!this.map) return;
    const pos = this.smoothed.get(kart.id) || { lat: kart.lat, lng: kart.lng };
    this.map.flyTo({ center: [pos.lng, pos.lat], zoom: 18, speed: 1.2 });
    this.markers.get(kart.id)?.togglePopup();
  }

  destroy() {
    for (const raf of this.rafHandles.values()) cancelAnimationFrame(raf);
    this.rafHandles.clear();
    for (const marker of this.markers.values()) marker.remove();
    this.markers.clear();
    this.smoothed.clear();
    this.map = null;
  }
}
