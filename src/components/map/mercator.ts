import type { LatLng } from '@/api/types';

export const TILE = 256;

export function project({ lat, lng }: LatLng, z: number) {
  const scale = TILE * 2 ** z;
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return { x: ((lng + 180) / 360) * scale, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * scale };
}

export function unproject(x: number, y: number, z: number): LatLng {
  const scale = TILE * 2 ** z;
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  return { lat: (180 / Math.PI) * Math.atan(Math.sinh(n)), lng };
}

export function fitView(points: LatLng[], width: number, height: number, fallback: LatLng, maxZoom = 16) {
  if (!points.length) return { center: fallback, zoom: 12 };
  if (points.length === 1) return { center: points[0]!, zoom: 15 };
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const sw = { lat: Math.min(...lats), lng: Math.min(...lngs) };
  const ne = { lat: Math.max(...lats), lng: Math.max(...lngs) };
  let zoom = maxZoom;
  for (; zoom > 3; zoom--) {
    const a = project(sw, zoom);
    const b = project(ne, zoom);
    if (Math.abs(b.x - a.x) < width * 0.8 && Math.abs(a.y - b.y) < height * 0.8) break;
  }
  return { center: { lat: (sw.lat + ne.lat) / 2, lng: (sw.lng + ne.lng) / 2 }, zoom };
}
