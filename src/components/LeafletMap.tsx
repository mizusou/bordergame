import React, { useRef, useEffect, useState, useMemo } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { BorderGeometryData, BorderItem } from '../types/game.ts';
import { Plus, Minus, RotateCcw } from 'lucide-react';
import { getClosestPointOnGeometry } from '../utils/geo.ts';
import { getCachedBorderGeometry, loadBorderGeometry } from '../utils/neighbors.ts';

function flattenAndStrideCoords(
  geom: GeoJSON.LineString | GeoJSON.MultiLineString,
  maxSamples = 250
): Array<[number, number]> {
  const raw: Array<[number, number]> = [];
  if (geom.type === 'LineString') {
    for (const c of geom.coordinates as Array<[number, number]>) raw.push(c);
  } else {
    for (const line of geom.coordinates as Array<Array<[number, number]>>) {
      for (const c of line) raw.push(c);
    }
  }
  if (raw.length <= maxSamples) return raw;
  const step = Math.ceil(raw.length / maxSamples);
  const sampled: Array<[number, number]> = [];
  for (let i = 0; i < raw.length; i += step) sampled.push(raw[i]);
  return sampled;
}

function computeGeometryBounds(geom: GeoJSON.LineString | GeoJSON.MultiLineString): L.LatLngBounds {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;

  const visit = (coord: [number, number]) => {
    const [lon, lat] = coord;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
  };

  if (geom.type === 'LineString') {
    for (const c of geom.coordinates as Array<[number, number]>) visit(c);
  } else {
    for (const line of geom.coordinates as Array<Array<[number, number]>>) {
      for (const c of line) visit(c);
    }
  }

  return L.latLngBounds([minLat, minLon], [maxLat, maxLon]);
}

function createSideBadgeElement(text: string): HTMLElement {
  const el = document.createElement('div');
  el.textContent = text;
  el.className =
    'px-2.5 py-1 rounded bg-emerald-700 text-white border border-emerald-800 text-[11px] font-semibold tracking-tight w-max -translate-x-1/2 -translate-y-1/2 pointer-events-none select-none shadow-sm';
  return el;
}

interface LeafletMapProps {
  theme: 'light' | 'dark';
  border: BorderItem;
  unlockedHints: number;
  lockedCountry: string | null;
  guessedCountries: string[];
}

export const LeafletMap: React.FC<LeafletMapProps> = ({
  theme,
  border,
  unlockedHints,
  lockedCountry,
  guessedCountries,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const themeRef = useRef<'light' | 'dark'>(theme);
  themeRef.current = theme;

  const fittedRef = useRef(false);

  const gridLayerRef = useRef<L.GridLayer | null>(null);
  const borderLayerRef = useRef<L.LayerGroup | null>(null);
  const stubsLayerRef = useRef<L.LayerGroup | null>(null);
  const labelsLayerRef = useRef<L.LayerGroup | null>(null);

  const [geomData, setGeomData] = useState<BorderGeometryData | null>(() =>
    getCachedBorderGeometry(border.key)
  );
  const [geomError, setGeomError] = useState(false);

  // Load this border's geometry on demand
  useEffect(() => {
    const cached = getCachedBorderGeometry(border.key);
    if (cached) {
      setGeomData(cached);
      setGeomError(false);
      return;
    }
    let cancelled = false;
    setGeomError(false);
    loadBorderGeometry(border.key)
      .then((data) => {
        if (!cancelled) setGeomData(data);
      })
      .catch(() => {
        if (!cancelled) setGeomError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [border.key]);

  // Precompute geometry metrics once per border geometry load
  const borderBounds = useMemo(
    () => (geomData ? computeGeometryBounds(geomData.geometry) : null),
    [geomData]
  );
  const sampledCoords = useMemo(
    () => (geomData ? flattenAndStrideCoords(geomData.geometry) : []),
    [geomData]
  );
  const sideADefaultPt = useMemo(
    () =>
      geomData && border.sideAAnchor
        ? getClosestPointOnGeometry(geomData.geometry, border.sideAAnchor)
        : null,
    [geomData, border.sideAAnchor]
  );
  const sideBDefaultPt = useMemo(
    () =>
      geomData && border.sideBAnchor
        ? getClosestPointOnGeometry(geomData.geometry, border.sideBAnchor)
        : null,
    [geomData, border.sideBAnchor]
  );

  // Keep latest bounds in a ref so ResizeObserver fits as soon as geometry arrives
  const borderBoundsRef = useRef<L.LatLngBounds | null>(null);
  borderBoundsRef.current = borderBounds;

  // Initialize Leaflet map once per mounted component (parent keys on mode + border.id)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const [lon, lat] = border.midpoint;

    const map = L.map(el, {
      center: [lat, lon],
      zoom: 6,
      zoomControl: false,
      attributionControl: false,
      minZoom: 2,
      maxZoom: 18,
      zoomSnap: 1,
      zoomDelta: 1,
      wheelDebounceTime: 25,
      preferCanvas: false,
    });

    const getFitPadding = (): [number, number] => {
      const w = map.getSize().x;
      return w < 500 ? [40, 40] : [64, 64];
    };

    const fitInitial = () => {
      map.invalidateSize();
      const b = borderBoundsRef.current;
      if (!fittedRef.current && b && b.isValid() && map.getSize().x > 20) {
        map.fitBounds(b, { padding: getFitPadding(), animate: false });
        fittedRef.current = true;
      }
    };

    fitInitial();
    const rafId = requestAnimationFrame(fitInitial);

    const resizeObserver = new ResizeObserver(fitInitial);
    resizeObserver.observe(el);

    const SubtleGridLayer = L.GridLayer.extend({
      createTile: () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const tile = document.createElement('canvas');
        tile.width = 256 * dpr;
        tile.height = 256 * dpr;
        tile.style.width = '256px';
        tile.style.height = '256px';
        const ctx = tile.getContext('2d');
        if (ctx) {
          ctx.scale(dpr, dpr);
          const isLight = themeRef.current === 'light';
          ctx.fillStyle = isLight ? '#fbfaf7' : '#121418';
          ctx.fillRect(0, 0, 256, 256);

          // Single-edge hairline grid (avoids double 2px seams between adjacent tiles)
          ctx.strokeStyle = isLight ? '#eceae2' : '#1b1e25';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0.5, 0);
          ctx.lineTo(0.5, 256);
          ctx.moveTo(0, 0.5);
          ctx.lineTo(256, 0.5);
          ctx.stroke();

          // Subtle faint sub-ticks at center
          ctx.strokeStyle = isLight ? '#dcd9ce' : '#292d37';
          ctx.beginPath();
          ctx.moveTo(128.5, 123);
          ctx.lineTo(128.5, 134);
          ctx.moveTo(123, 128.5);
          ctx.lineTo(134, 128.5);
          ctx.stroke();
        }
        return tile;
      },
    });

    const grid = new (SubtleGridLayer as unknown as new () => L.GridLayer)();
    grid.addTo(map);
    gridLayerRef.current = grid;

    stubsLayerRef.current = L.layerGroup().addTo(map);
    borderLayerRef.current = L.layerGroup().addTo(map);
    labelsLayerRef.current = L.layerGroup().addTo(map);

    mapRef.current = map;

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      gridLayerRef.current = null;
      stubsLayerRef.current = null;
      borderLayerRef.current = null;
      labelsLayerRef.current = null;
      fittedRef.current = false;
    };
  }, [border.midpoint]);

  // Redraw grid tiles in-place when theme changes
  useEffect(() => {
    const map = mapRef.current;
    const grid = gridLayerRef.current;
    if (map && grid && map.hasLayer(grid)) {
      grid.redraw();
    }
  }, [theme]);

  // Main border line + endpoint markers
  useEffect(() => {
    const group = borderLayerRef.current;
    const map = mapRef.current;
    if (!group || !map) return;
    group.clearLayers();
    if (!geomData || !borderBounds) return;

    const isLight = theme === 'light';
    const lineColor = isLight ? '#141414' : '#f4f4f5';

    if (!isLight) {
      group.addLayer(
        L.geoJSON(geomData.geometry as any, {
          interactive: false,
          style: {
            color: lineColor,
            weight: 7,
            opacity: 0.14,
            lineCap: 'round',
            lineJoin: 'round',
          },
        })
      );
    }

    group.addLayer(
      L.geoJSON(geomData.geometry as any, {
        interactive: false,
        style: {
          color: lineColor,
          weight: 3,
          opacity: 1,
          lineCap: 'round',
          lineJoin: 'round',
        },
      })
    );

    for (const ep of geomData.endpoints) {
      const [lon, lat] = ep.coordinates;
      const dot = document.createElement('div');
      dot.className =
        ep.type === 'coast'
          ? 'w-2.5 h-2.5 rounded-full bg-[#c92a2a] border-2 border-white dark:border-[#111317] -translate-x-1/2 -translate-y-1/2 pointer-events-none shadow-sm'
          : 'w-2.5 h-2.5 rounded-full bg-[#141414] dark:bg-white border-2 border-white dark:border-[#111317] -translate-x-1/2 -translate-y-1/2 pointer-events-none shadow-sm';
      const icon = L.divIcon({
        className: 'endpoint-marker',
        html: dot,
        iconSize: [0, 0],
      });
      group.addLayer(L.marker([lat, lon], { icon, interactive: false }));
    }

    if (borderBounds.isValid() && map.getSize().x > 20 && !fittedRef.current) {
      const pad: [number, number] = map.getSize().x < 500 ? [40, 40] : [64, 64];
      fittedRef.current = true;
      map.fitBounds(borderBounds, { padding: pad, animate: false });
    }
  }, [geomData, borderBounds, theme]);

  // Context stubs (Hint 2)
  useEffect(() => {
    const group = stubsLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!geomData || unlockedHints < 2) return;

    const color = '#71717a';
    for (const stub of geomData.contextStubs) {
      const latLngs = stub.map((c) => [c[1], c[0]] as [number, number]);
      group.addLayer(
        L.polyline(latLngs, {
          color,
          weight: 1.5,
          dashArray: '4, 5',
          opacity: 0.7,
          interactive: false,
        })
      );
    }
  }, [geomData, unlockedHints, theme]);

  // Dynamic country side labels (half-match during guessing) with rAF throttling
  useEffect(() => {
    const map = mapRef.current;
    const group = labelsLayerRef.current;
    if (!map || !group) return;
    group.clearLayers();

    const showA =
      lockedCountry === border.countryA.name || guessedCountries.includes(border.countryA.name);
    const showB =
      lockedCountry === border.countryB.name || guessedCountries.includes(border.countryB.name);

    if (!showA && !showB) return;

    const accentStroke = '#15803d';

    const createSide = (
      name: string,
      anchor: [number, number],
      defaultBorderPt: [number, number]
    ) => {
      const leader = L.polyline([], {
        color: accentStroke,
        weight: 1.5,
        dashArray: '3, 4',
        opacity: 0.75,
        interactive: false,
      });
      const dot = L.circleMarker([defaultBorderPt[1], defaultBorderPt[0]], {
        radius: 3,
        fillColor: accentStroke,
        color: '#ffffff',
        weight: 1.5,
        fillOpacity: 1,
        interactive: false,
      });
      const marker = L.marker([anchor[1], anchor[0]], {
        icon: L.divIcon({
          className: 'custom-map-label',
          html: createSideBadgeElement(name),
          iconSize: [0, 0],
        }),
        interactive: false,
      });
      group.addLayer(leader);
      group.addLayer(dot);
      group.addLayer(marker);
      return { leader, dot, marker, anchor, defaultBorderPt };
    };

    const sides = [
      showA && border.sideAAnchor && sideADefaultPt
        ? createSide(border.countryA.name, border.sideAAnchor, sideADefaultPt)
        : null,
      showB && border.sideBAnchor && sideBDefaultPt
        ? createSide(border.countryB.name, border.sideBAnchor, sideBDefaultPt)
        : null,
    ].filter((s): s is NonNullable<typeof s> => s !== null);

    if (sides.length === 0) return;

    const computePosition = (anchor: [number, number], defaultPt: [number, number]) => {
      const size = map.getSize();
      const center = L.point(size.x / 2, size.y / 2);

      let bestPt = defaultPt;
      let minCenterDist = Infinity;
      for (const c of sampledCoords) {
        const pt = map.latLngToContainerPoint([c[1], c[0]]);
        if (pt.x >= 28 && pt.x <= size.x - 28 && pt.y >= 28 && pt.y <= size.y - 28) {
          const d = pt.distanceTo(center);
          if (d < minCenterDist) {
            minCenterDist = d;
            bestPt = c;
          }
        }
      }

      const borderScreen = map.latLngToContainerPoint([bestPt[1], bestPt[0]]);
      const anchorScreen = map.latLngToContainerPoint([anchor[1], anchor[0]]);
      const dx = anchorScreen.x - borderScreen.x;
      const dy = anchorScreen.y - borderScreen.y;
      const len = Math.hypot(dx, dy);

      const ux = len > 0.001 ? dx / len : 1;
      const uy = len > 0.001 ? dy / len : 0;
      const minOffset = Math.hypot(ux * 42, uy * 14) + 26;
      const targetOffset = Math.max(minOffset, Math.min(len, 115));

      const labelLatLng = map.containerPointToLatLng(
        L.point(borderScreen.x + ux * targetOffset, borderScreen.y + uy * targetOffset)
      );

      return {
        borderLatLng: [bestPt[1], bestPt[0]] as [number, number],
        labelLatLng: [labelLatLng.lat, labelLatLng.lng] as [number, number],
      };
    };

    const updateAll = () => {
      for (const s of sides) {
        const pos = computePosition(s.anchor, s.defaultBorderPt);
        s.marker.setLatLng(pos.labelLatLng);
        s.leader.setLatLngs([pos.borderLatLng, pos.labelLatLng]);
        s.dot.setLatLng(pos.borderLatLng);
      }
    };

    let raf = 0;
    const scheduleUpdate = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        updateAll();
      });
    };

    map.on('move zoom viewreset resize', scheduleUpdate);
    updateAll();

    return () => {
      if (raf) cancelAnimationFrame(raf);
      map.off('move zoom viewreset resize', scheduleUpdate);
    };
  }, [
    border.countryA.name,
    border.countryB.name,
    border.sideAAnchor,
    border.sideBAnchor,
    sideADefaultPt,
    sideBDefaultPt,
    sampledCoords,
    lockedCountry,
    guessedCountries,
  ]);

  const handleZoomIn = () => mapRef.current?.zoomIn();
  const handleZoomOut = () => mapRef.current?.zoomOut();
  const handleReset = () => {
    const map = mapRef.current;
    if (!map || !borderBounds || !borderBounds.isValid()) return;
    const pad: [number, number] = map.getSize().x < 500 ? [40, 40] : [64, 64];
    map.fitBounds(borderBounds, { padding: pad, animate: true });
  };

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" />

      {!geomData && (
        <div className="absolute inset-0 z-[999] flex items-center justify-center pointer-events-none">
          <span className="text-xs text-[var(--muted)]">
            {geomError ? 'Could not load border geometry.' : 'Loading…'}
          </span>
        </div>
      )}

      {/* Minimal North indicator */}
      <div
        className="absolute top-3 left-3 z-[1000] pointer-events-none select-none flex flex-col items-center gap-0.5 text-[var(--muted)]"
        aria-hidden="true"
      >
        <svg width="10" height="12" viewBox="0 0 10 12" fill="none" className="opacity-75">
          <path d="M5 1L8.5 7.5H1.5L5 1Z" fill="currentColor" />
          <line x1="5" y1="7.5" x2="5" y2="11.5" stroke="currentColor" strokeWidth="1.2" />
        </svg>
        <span className="text-[10px] font-mono font-medium leading-none opacity-80">N</span>
      </div>

      {/* Minimal zoom & reset controls */}
      <div className="absolute bottom-3 right-3 z-[1000] flex flex-col rounded-md border border-[var(--border)] bg-[var(--surface)]/95 divide-y divide-[var(--border)] overflow-hidden backdrop-blur-sm">
        <button
          type="button"
          onClick={handleZoomIn}
          className="p-1.5 text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
          aria-label="Zoom in"
          title="Zoom in"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          className="p-1.5 text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
          aria-label="Zoom out"
          title="Zoom out"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleReset}
          className="p-1.5 text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
          aria-label="Reset view"
          title="Reset view"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
