import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { LatLng } from '@/api/types';
import { Icon } from '@/design/Icon';
import type { IconName } from '@/design/icons';
import { useT } from '@/i18n';
import { usePrefs } from '@/stores/prefs';
import { fitView, project, TILE, unproject } from './mercator';

export type MarkerKind = 'idle' | 'trip' | 'pick' | 'arr' | 'req' | 'sos' | 'off' | 'pickup' | 'drop';

export interface MapMarker extends LatLng {
  id: string;
  kind: MarkerKind;
  icon?: IconName;
  title?: string;
  selected?: boolean;
  onClick?: () => void;
}

export interface MapRoute {
  id: string;
  from: LatLng;
  to: LatLng;
  color?: string;
}

interface MapViewProps {
  markers: MapMarker[];
  routes?: MapRoute[];
  className?: string;
  style?: CSSProperties;
  legend?: ReactNode;
  popup?: { at: LatLng; content: ReactNode; onClose: () => void } | null;
  fallbackCenter?: LatLng;
  controls?: boolean;
  glideMs?: number;
}

// Lahore — where the seeded riders operate.
const DEFAULT_CENTER: LatLng = { lat: 31.5204, lng: 74.3587 };
const MIN_Z = 3;
const MAX_Z = 18;

// OpenStreetMap's own tiles need no key; they have no dark style, so dark mode recolours them in CSS.
const tileUrl = (z: number, x: number, y: number) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;

export function MapView({
  markers,
  routes = [],
  className = '',
  style,
  legend,
  popup,
  fallbackCenter = DEFAULT_CENTER,
  controls = true,
  glideMs = 0,
}: MapViewProps) {
  const t = useT();
  const dark = usePrefs((s) => s.theme === 'dark');
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<{ center: LatLng; zoom: number } | null>(null);
  const drag = useRef<{ x: number; y: number; c: { x: number; y: number } } | null>(null);
  const touched = useRef(false);
  const [dragging, setDragging] = useState(false);

  const points = useMemo(() => [...markers, ...routes.flatMap((r) => [r.from, r.to])], [markers, routes]);
  const fit = () => size.w && setView(fitView(points, size.w, size.h, fallbackCenter));

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fit once data first arrives; afterwards keep the user's pan/zoom.
  useEffect(() => {
    if (!size.w || touched.current) return;
    setView(fitView(points, size.w, size.h, fallbackCenter));
  }, [points, size.w, size.h, fallbackCenter]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      touched.current = true;
      setView((v) => (v ? { ...v, zoom: Math.max(MIN_Z, Math.min(MAX_Z, v.zoom + (e.deltaY < 0 ? 1 : -1))) } : v));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const z = view?.zoom ?? 12;
  const c = project(view?.center ?? fallbackCenter, z);
  const origin = { x: c.x - size.w / 2, y: c.y - size.h / 2 };
  const toPx = (p: LatLng) => {
    const q = project(p, z);
    return { x: q.x - origin.x, y: q.y - origin.y };
  };
  // Markers sit in a layer pinned to a fixed point, so panning moves only the layer and a
  // marker's own left/top changes only when its position does; that change is what glides.
  const anchor = project(fallbackCenter, z);
  const toLayer = (p: LatLng) => {
    const q = project(p, z);
    return { left: q.x - anchor.x, top: q.y - anchor.y };
  };

  const tiles: { key: string; src: string; left: number; top: number }[] = [];
  if (size.w) {
    const n = 2 ** z;
    for (let tx = Math.floor(origin.x / TILE); tx <= Math.floor((origin.x + size.w) / TILE); tx++)
      for (let ty = Math.floor(origin.y / TILE); ty <= Math.floor((origin.y + size.h) / TILE); ty++) {
        if (ty < 0 || ty >= n) continue;
        const wx = ((tx % n) + n) % n;
        tiles.push({
          key: `${z}/${tx}/${ty}`,
          src: tileUrl(z, wx, ty),
          left: tx * TILE - origin.x,
          top: ty * TILE - origin.y,
        });
      }
  }

  const endDrag = () => {
    drag.current = null;
    setDragging(false);
  };

  const zoomBy = (d: number) => {
    touched.current = true;
    setView((v) => (v ? { ...v, zoom: Math.max(MIN_Z, Math.min(MAX_Z, v.zoom + d)) } : v));
  };

  return (
    <div
      ref={box}
      className={`mapbox ${className}`}
      style={{ touchAction: 'none', cursor: dragging ? 'grabbing' : 'grab', ...style }}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button,a,.map-pop')) return;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, c };
        setDragging(true);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        touched.current = true;
        setView({ zoom: z, center: unproject(d.c.x - (e.clientX - d.x), d.c.y - (e.clientY - d.y), z) });
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <div className={`map-tiles${dark ? ' dark' : ''}`} aria-hidden="true">
        {tiles.map((tile) => (
          <img
            key={tile.key}
            src={tile.src}
            alt=""
            draggable={false}
            width={TILE}
            height={TILE}
            style={{ position: 'absolute', left: tile.left, top: tile.top, userSelect: 'none' }}
          />
        ))}
      </div>
      <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 2, pointerEvents: 'none' }}>
        {routes.map((r) => {
          const a = toPx(r.from);
          const b = toPx(r.to);
          const d = `M${a.x} ${a.y} L${b.x} ${b.y}`;
          return (
            <g key={r.id}>
              <path d={d} stroke="rgba(0,0,0,.18)" strokeWidth={10} fill="none" transform="translate(0 2)" />
              <path
                d={d}
                stroke={r.color ?? 'var(--route)'}
                strokeWidth={7}
                fill="none"
                strokeLinecap="round"
                className="route-line"
              />
              <path
                d={d}
                stroke="#fff"
                strokeWidth={2}
                fill="none"
                strokeDasharray="2 9"
                strokeLinecap="round"
                opacity={0.8}
              />
            </g>
          );
        })}
      </svg>
      <div
        key={z}
        className="mk-layer"
        style={{
          transform: `translate(${anchor.x - origin.x}px, ${anchor.y - origin.y}px)`,
          ['--glide' as string]: `${glideMs}ms`,
        }}
      >
        {markers.map((m) => {
          const pos = toLayer(m);
          if (m.kind === 'pickup' || m.kind === 'drop')
            return (
              <div key={m.id} className="mk" style={pos} title={m.title}>
                <div className={`pinD ${m.kind === 'drop' ? 'd' : ''}`} />
              </div>
            );
          return (
            <div key={m.id} className="mk" style={{ ...pos, zIndex: m.selected ? 9 : undefined }}>
              <button
                type="button"
                className={`dotmk ${m.kind === 'idle' ? '' : m.kind} ${m.selected ? 'sel' : ''}`}
                title={m.title}
                aria-label={m.title}
                onClick={m.onClick}
              >
                <Icon name={m.icon ?? 'bike'} />
              </button>
            </div>
          );
        })}
      </div>
      {legend}
      {popup && (
        <div className="map-pop" style={toPx(popup.at)}>
          <button
            type="button"
            className="icon-btn x"
            style={{ width: 26, height: 26 }}
            onClick={popup.onClose}
            aria-label={t('Close')}
          >
            <Icon name="close" />
          </button>
          {popup.content}
        </div>
      )}
      {controls && (
        <div
          style={{
            position: 'absolute',
            bottom: 28,
            insetInlineEnd: 10,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            zIndex: 6,
          }}
        >
          <button type="button" className="icon-btn" onClick={() => zoomBy(1)} aria-label={t('Zoom in')}>
            <Icon name="plus" />
          </button>
          <button type="button" className="icon-btn" onClick={() => zoomBy(-1)} aria-label={t('Zoom out')}>
            <Icon name="minus" />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              touched.current = false;
              fit();
            }}
            aria-label={t('Fit to markers')}
          >
            <Icon name="locate" />
          </button>
        </div>
      )}
      <div
        className="small"
        style={{
          position: 'absolute',
          bottom: 0,
          insetInlineEnd: 0,
          zIndex: 6,
          background: 'var(--surface)',
          opacity: 0.85,
          padding: '1px 6px',
          fontSize: 10,
        }}
      >
        ©{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OpenStreetMap
        </a>{' '}
      </div>
    </div>
  );
}
