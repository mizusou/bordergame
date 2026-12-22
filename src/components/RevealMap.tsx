import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Map as MapLibreMap,
  Marker,
  setWorkerUrl,
  type GeoJSONSource,
  type FilterSpecification,
  type LayerSpecification,
  type LngLatBoundsLike,
  type StyleSpecification,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { BorderGeometryData, BorderItem } from '../types/game.ts';
import { Plus, Minus, RotateCcw } from 'lucide-react';
import { getClosestPointOnGeometry } from '../utils/geo.ts';
import { getCachedBorderGeometry, loadBorderGeometry } from '../utils/neighbors.ts';

setWorkerUrl(maplibreWorkerUrl);

type Theme = 'light' | 'dark';
type MapStyle = 'canvas' | 'satellite';

const OPENFREEMAP_STYLE_URLS: Record<Theme, string> = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};

// Map Natural Earth ISO-A3 codes to OpenMapTiles/OSM adm0 codes where they differ
const ISO_A3_TO_OSM: Record<string, string> = {
  KOS: 'XKK',
};

const baseStyleCache: Partial<Record<Theme, StyleSpecification>> = {};
const baseStylePromises: Partial<Record<Theme, Promise<StyleSpecification>>> = {};

export function prefetchRevealStyle(theme: Theme): void {
  loadBaseStyle(theme).catch(() => {});
}

function loadBaseStyle(theme: Theme): Promise<StyleSpecification> {
  const cached = baseStyleCache[theme];
  if (cached) return Promise.resolve(cached);
  const inFlight = baseStylePromises[theme];
  if (inFlight) return inFlight;

  const promise = fetch(OPENFREEMAP_STYLE_URLS[theme])
    .then((res) => {
      if (!res.ok) throw new Error(`Failed to load ${theme} map style`);
      return res.json() as Promise<StyleSpecification>;
    })
    .then((style) => {
      baseStyleCache[theme] = style;
      delete baseStylePromises[theme];
      return style;
    })
    .catch((err) => {
      delete baseStylePromises[theme];
      throw err;
    });

  baseStylePromises[theme] = promise;
  return promise;
}

const ENGLISH_LABEL_EXPR = [
  'coalesce',
  ['get', 'name_en'],
  ['get', 'name:latin'],
  ['get', 'name'],
] as any;

const COUNTRY_BORDER_WIDTH = [
  'interpolate',
  ['linear'],
  ['zoom'],
  2,
  1.1,
  6,
  2.0,
  12,
  2.8,
] as any;

const COUNTRY_BORDER_CASING_WIDTH = [
  'interpolate',
  ['linear'],
  ['zoom'],
  2,
  2.4,
  6,
  3.8,
  12,
  5.2,
] as any;

const COUNTRY_BORDER_FILTER: FilterSpecification = [
  'all',
  ['==', ['get', 'admin_level'], 2],
  ['!=', ['get', 'maritime'], 1],
  ['!=', ['get', 'disputed'], 1],
];

const DISPUTED_BORDER_FILTER: FilterSpecification = [
  'all',
  ['!=', ['get', 'maritime'], 1],
  ['==', ['get', 'disputed'], 1],
];

const HIDDEN_LAYER_PATTERNS = [
  /^building$/,
  /^landuse_residential$/,
  /^landuse_park$/,
  /^park$/,
  /^landcover_wood$/,
  /^railway/,
  /^aeroway/,
  /^tunnel_/,
  /^road_/,
  /^highway_path$/,
  /^highway_minor$/,
  /^highway_major_casing$/,
  /^highway_major_subtle$/,
  /^highway_motorway_casing$/,
  /^highway_motorway_subtle$/,
  /^highway_motorway_bridge_/,
  /^highway[-_]name/,
  /^highway-shield/,
  /^road_shield/,
  /^airport$/,
  /^waterway_line_label$/,
  /^label_other$/,
  /^label_village$/,
  /^label_town$/,
  /^label_state$/,
  /^place_other$/,
  /^place_suburb$/,
  /^place_village$/,
  /^place_town$/,
  /^place_state$/,
];

function isCountryLabelLayer(id: string): boolean {
  return id.startsWith('label_country_') || id.startsWith('place_country_');
}

function isCityLabelLayer(id: string): boolean {
  return (
    id === 'label_city' ||
    id === 'label_city_capital' ||
    id === 'place_city' ||
    id === 'place_city_large'
  );
}

function isWaterLabelLayer(id: string): boolean {
  return id.startsWith('water_name');
}

function isSubBoundaryLayer(id: string): boolean {
  return id === 'boundary_3' || id === 'boundary_state';
}

function isCountryBoundaryLayer(id: string): boolean {
  return id === 'boundary_2' || id === 'boundary_country_z0-4' || id === 'boundary_country_z5-';
}

function isDisputedBoundaryLayer(id: string): boolean {
  return id === 'boundary_disputed';
}

function buildRevealStyle(
  base: StyleSpecification,
  theme: Theme,
  mapStyle: MapStyle
): StyleSpecification {
  const isLight = theme === 'light';
  const isSat = mapStyle === 'satellite';

  const cloned = structuredClone(base) as StyleSpecification;

  cloned.sources = {
    ...cloned.sources,
    'arcgis-satellite': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 18,
    },
  };

  const landColor = isLight ? '#f4f3ef' : '#21252d';
  const waterColor = isLight ? '#c5d4e2' : '#0b0e14';
  const coastColor = isLight ? '#8197ad' : '#4f5a6b';
  const iceColor = isLight ? '#fbfbfa' : '#2c323d';
  const roadColor = isLight ? '#dad9d1' : '#2d333f';
  const countryBorderColor = isSat ? '#ffffff' : isLight ? '#3f3f46' : '#c4c9d2';
  const disputedBorderColor = isSat ? '#f4f4f5' : isLight ? '#52525b' : '#b4bac4';
  const subBorderColor = isLight ? '#b8b6ad' : '#3a414e';
  const labelColor = isSat ? '#ffffff' : isLight ? '#1f2328' : '#e8eaee';
  const labelHaloColor = isSat ? 'rgba(0,0,0,0.75)' : isLight ? '#f4f3ef' : '#21252d';
  const cityLabelColor = isLight ? '#52525b' : '#9ca3af';
  const waterLabelColor = isSat ? '#dbeafe' : isLight ? '#5a728a' : '#64748b';

  const outLayers: LayerSpecification[] = [];
  let addedCustomBorders = false;
  let addedSatelliteLayer = false;

  for (const layer of cloned.layers) {
    const id = layer.id;

    if (id === 'background') {
      outLayers.push({
        ...layer,
        paint: { 'background-color': isSat ? '#0d1117' : landColor },
      } as LayerSpecification);
      if (!addedSatelliteLayer) {
        outLayers.push({
          id: 'satellite-imagery',
          type: 'raster',
          source: 'arcgis-satellite',
          layout: { visibility: isSat ? 'visible' : 'none' },
          paint: { 'raster-fade-duration': 150 },
        });
        addedSatelliteLayer = true;
      }
      continue;
    }

    if (HIDDEN_LAYER_PATTERNS.some((re) => re.test(id))) {
      continue;
    }

    // Hide original vector land/water/roads on satellite mode so imagery shines through
    if (id === 'water') {
      if (isSat) continue;
      outLayers.push({
        ...layer,
        paint: {
          'fill-antialias': true,
          'fill-color': waterColor,
        },
      } as LayerSpecification);
      outLayers.push({
        id: 'atlas-coastline',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'water',
        filter: [
          'all',
          ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false],
          ['==', ['get', 'class'], 'ocean'],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': coastColor,
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 1, 0.75, 6, 0.9],
          'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.75, 6, 1.15, 12, 1.5],
        },
      });
      continue;
    }

    if (id === 'landcover_ice_shelf' || id === 'landcover_glacier') {
      if (isSat) continue;
      outLayers.push({
        ...layer,
        paint: {
          ...(layer as any).paint,
          'fill-color': iceColor,
        },
      } as LayerSpecification);
      continue;
    }

    if (id === 'waterway') {
      if (isSat) continue;
      outLayers.push({
        ...layer,
        minzoom: 6,
        paint: {
          'line-color': waterColor,
          'line-opacity': 0.7,
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.5, 12, 1.5],
        },
      } as LayerSpecification);
      continue;
    }

    if (id === 'highway_motorway_inner' || id === 'highway_major_inner') {
      if (isSat) continue;
      outLayers.push({
        ...layer,
        minzoom: 7,
        paint: {
          'line-color': roadColor,
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0, 9, 0.65],
          'line-width': id === 'highway_motorway_inner'
            ? ['interpolate', ['linear'], ['zoom'], 7, 0.6, 12, 1.8]
            : ['interpolate', ['linear'], ['zoom'], 7, 0.4, 12, 1.2],
        },
      } as LayerSpecification);
      continue;
    }

    if (isSubBoundaryLayer(id)) {
      if (isSat) continue;
      outLayers.push({
        id: 'atlas-boundary-sub',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'boundary',
        minzoom: 5,
        filter: [
          'all',
          ['>=', ['get', 'admin_level'], 3],
          ['<=', ['get', 'admin_level'], 6],
          ['!=', ['get', 'maritime'], 1],
          ['!=', ['get', 'disputed'], 1],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': subBorderColor,
          'line-dasharray': [2, 2],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.25, 8, 0.55],
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.6, 10, 1.1],
        },
      });
      continue;
    }

    // Replace all default country/disputed boundary layers with a single crisp pair
    if (isCountryBoundaryLayer(id) || isDisputedBoundaryLayer(id)) {
      if (!addedCustomBorders) {
        if (isSat) {
          outLayers.push({
            id: 'atlas-boundary-country-casing',
            type: 'line',
            source: 'openmaptiles',
            'source-layer': 'boundary',
            filter: COUNTRY_BORDER_FILTER,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': 'rgba(0,0,0,0.6)',
              'line-width': COUNTRY_BORDER_CASING_WIDTH,
              'line-blur': 0.5,
            },
          });
        }
        outLayers.push({
          id: 'atlas-boundary-country',
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'boundary',
          filter: COUNTRY_BORDER_FILTER,
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': countryBorderColor,
            'line-opacity': ['interpolate', ['linear'], ['zoom'], 0, 0.55, 3, 0.95],
            'line-width': COUNTRY_BORDER_WIDTH,
          },
        });
        outLayers.push({
          id: 'atlas-boundary-disputed',
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'boundary',
          filter: DISPUTED_BORDER_FILTER,
          layout: { 'line-cap': 'butt', 'line-join': 'round' },
          paint: {
            'line-color': disputedBorderColor,
            'line-dasharray': [2, 2],
            'line-opacity': ['interpolate', ['linear'], ['zoom'], 0, 0.45, 3, 0.85],
            'line-width': ['interpolate', ['linear'], ['zoom'], 2, 1.0, 6, 1.6, 12, 2.2],
          },
        });
        addedCustomBorders = true;
      }
      continue;
    }

    if (isWaterLabelLayer(id)) {
      outLayers.push({
        ...layer,
        layout: {
          ...(layer as any).layout,
          'text-field': ENGLISH_LABEL_EXPR,
        },
        paint: {
          ...(layer as any).paint,
          'text-color': waterLabelColor,
          'text-opacity': isSat ? 0.75 : 0.7,
          'text-halo-color': labelHaloColor,
          'text-halo-width': 1,
        },
      } as LayerSpecification);
      continue;
    }

    if (isCityLabelLayer(id)) {
      if (isSat) continue;
      const isCapital = id === 'label_city_capital' || id === 'place_city_large';
      outLayers.push({
        ...layer,
        minzoom: isCapital ? 5 : 7,
        layout: {
          ...(layer as any).layout,
          'text-field': ENGLISH_LABEL_EXPR,
        },
        paint: {
          ...(layer as any).paint,
          'text-color': cityLabelColor,
          'text-opacity': 0.8,
          'text-halo-color': labelHaloColor,
          'text-halo-width': 1.2,
        },
      } as LayerSpecification);
      continue;
    }

    if (isCountryLabelLayer(id)) {
      outLayers.push({
        ...layer,
        layout: {
          ...(layer as any).layout,
          'text-field': ENGLISH_LABEL_EXPR,
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.08,
        },
        paint: {
          ...(layer as any).paint,
          'text-color': labelColor,
          'text-halo-color': labelHaloColor,
          'text-halo-width': 1.6,
          'text-halo-blur': 0.5,
        },
      } as LayerSpecification);
      continue;
    }

    outLayers.push(layer);
  }

  cloned.layers = outLayers;
  return cloned;
}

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

function computeLngLatBounds(
  geom: GeoJSON.LineString | GeoJSON.MultiLineString
): [[number, number], [number, number]] {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  const visit = (coord: [number, number]) => {
    const [lon, lat] = coord;
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  };
  if (geom.type === 'LineString') {
    for (const c of geom.coordinates as Array<[number, number]>) visit(c);
  } else {
    for (const line of geom.coordinates as Array<Array<[number, number]>>) {
      for (const c of line) visit(c);
    }
  }
  return [
    [minLon, minLat],
    [maxLon, maxLat],
  ];
}

function createBadgeElement(text: string, variant: 'solved' | 'missed'): HTMLElement {
  const el = document.createElement('div');
  el.textContent = text;
  const colorClass =
    variant === 'missed'
      ? 'bg-[#c92a2a] text-white border-[#a61e1e]'
      : 'bg-emerald-700 text-white border-emerald-800';
  el.className = `px-2.5 py-1 rounded ${colorClass} border text-[11px] font-semibold tracking-tight w-max pointer-events-none select-none shadow-sm`;
  return el;
}

function createEndpointElement(type: 'coast' | 'tripoint', isDark: boolean): HTMLElement {
  const el = document.createElement('div');
  const borderClass = isDark ? 'border-[#111317]' : 'border-white';
  const fillClass = type === 'coast' ? 'bg-[#c92a2a]' : isDark ? 'bg-white' : 'bg-[#141414]';
  el.className = `w-2.5 h-2.5 rounded-full ${fillClass} border-2 ${borderClass} pointer-events-none shadow-sm`;
  return el;
}

interface RevealMapProps {
  theme: Theme;
  border: BorderItem;
  unlockedHints: number;
  isWon: boolean;
}

const RevealMap: React.FC<RevealMapProps> = ({ theme, border, unlockedHints, isWon }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const sideMarkersRef = useRef<
    Array<{
      marker: Marker;
      el: HTMLElement;
      anchor: [number, number];
      defaultBorderPt: [number, number];
    }>
  >([]);
  const fittedRef = useRef(false);
  const styleReadyRef = useRef(false);
  const matchedVectorBorderRef = useRef(false);
  const themeRef = useRef<Theme>(theme);
  const mapStyleRef = useRef<MapStyle>('canvas');
  const isWonRef = useRef(isWon);
  const unlockedHintsRef = useRef(unlockedHints);

  const [mapStyle, setMapStyle] = useState<MapStyle>('canvas');
  const [geomData, setGeomData] = useState<BorderGeometryData | null>(() =>
    getCachedBorderGeometry(border.key)
  );
  const [loadedStyle, setLoadedStyle] = useState<{
    theme: Theme;
    style: StyleSpecification;
  } | null>(() => {
    const cached = baseStyleCache[theme];
    return cached ? { theme, style: cached } : null;
  });
  const [styleError, setStyleError] = useState(false);

  themeRef.current = theme;
  mapStyleRef.current = mapStyle;
  isWonRef.current = isWon;
  unlockedHintsRef.current = unlockedHints;

  // Load border geometry (almost always already cached from guessing)
  useEffect(() => {
    const cached = getCachedBorderGeometry(border.key);
    if (cached) {
      setGeomData(cached);
      return;
    }
    let cancelled = false;
    loadBorderGeometry(border.key)
      .then((data) => {
        if (!cancelled) setGeomData(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [border.key]);

  // Load OpenFreeMap base style for current theme
  useEffect(() => {
    const cached = baseStyleCache[theme];
    if (cached) {
      setLoadedStyle({ theme, style: cached });
      setStyleError(false);
      return;
    }
    let cancelled = false;
    setStyleError(false);
    loadBaseStyle(theme)
      .then((style) => {
        if (!cancelled) setLoadedStyle({ theme, style });
      })
      .catch(() => {
        if (!cancelled) setStyleError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [theme]);

  const borderBounds = useMemo(
    () => (geomData ? computeLngLatBounds(geomData.geometry) : null),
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

  const geomDataRef = useRef(geomData);
  const borderBoundsRef = useRef(borderBounds);
  const sampledCoordsRef = useRef(sampledCoords);
  const sideADefaultPtRef = useRef(sideADefaultPt);
  const sideBDefaultPtRef = useRef(sideBDefaultPt);
  geomDataRef.current = geomData;
  borderBoundsRef.current = borderBounds;
  sampledCoordsRef.current = sampledCoords;
  sideADefaultPtRef.current = sideADefaultPt;
  sideBDefaultPtRef.current = sideBDefaultPt;

  // Exact vector pair filter against OpenFreeMap's boundary layer (adm0_l / adm0_r)
  const vectorPairFilter = useMemo<FilterSpecification | null>(() => {
    const rawA = border.countryA.isoA3;
    const rawB = border.countryB.isoA3;
    if (!rawA || !rawB) return null;
    const isoA = ISO_A3_TO_OSM[rawA] || rawA;
    const isoB = ISO_A3_TO_OSM[rawB] || rawB;
    return [
      'all',
      ['==', ['get', 'admin_level'], 2],
      ['!=', ['get', 'maritime'], 1],
      [
        'any',
        ['all', ['==', ['get', 'adm0_l'], isoA], ['==', ['get', 'adm0_r'], isoB]],
        ['all', ['==', ['get', 'adm0_l'], isoB], ['==', ['get', 'adm0_r'], isoA]],
      ],
    ];
  }, [border.countryA.isoA3, border.countryB.isoA3]);
  const vectorPairFilterRef = useRef(vectorPairFilter);
  vectorPairFilterRef.current = vectorPairFilter;

  const getRevealPadding = (map: MapLibreMap) => {
    const rect = map.getContainer().getBoundingClientRect();
    const minDim = Math.min(rect.width, rect.height);
    const pad = Math.round(Math.max(48, Math.min(140, minDim * 0.28)));
    return { top: pad, bottom: pad, left: pad, right: pad };
  };

  // Add/update the target border overlays on top of whichever style is active
  const syncOverlayLayers = useRef<() => void>(() => {});
  const syncSideLabels = useRef<() => void>(() => {});

  syncSideLabels.current = () => {
    const map = mapRef.current;
    const sides = sideMarkersRef.current;
    if (!map || sides.length === 0) return;

    const canvas = map.getContainer();
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width <= 0 || height <= 0) return;
    const centerX = width / 2;
    const centerY = height / 2;
    const coords = sampledCoordsRef.current;

    const positioned = sides.map((s) => {
      let bestPt = s.defaultBorderPt;
      let minDistSq = Infinity;
      for (const c of coords) {
        const pt = map.project(c);
        if (pt.x >= 28 && pt.x <= width - 28 && pt.y >= 28 && pt.y <= height - 28) {
          const dSq = (pt.x - centerX) ** 2 + (pt.y - centerY) ** 2;
          if (dSq < minDistSq) {
            minDistSq = dSq;
            bestPt = c;
          }
        }
      }

      const borderScreen = map.project(bestPt);
      const anchorScreen = map.project(s.anchor);
      const dx = anchorScreen.x - borderScreen.x;
      const dy = anchorScreen.y - borderScreen.y;
      const len = Math.hypot(dx, dy);

      const ux = len > 0.001 ? dx / len : 1;
      const uy = len > 0.001 ? dy / len : 0;
      const minOffset = Math.hypot(ux * 42, uy * 14) + 28;
      const targetOffset = Math.max(minOffset, Math.min(len, 120));

      return {
        s,
        bestPt,
        labelX: borderScreen.x + ux * targetOffset,
        labelY: borderScreen.y + uy * targetOffset,
        ux,
        uy,
        w: s.el.offsetWidth || 88,
        h: s.el.offsetHeight || 26,
      };
    });

    // Separate side labels if their bounding boxes overlap at low zoom
    if (positioned.length === 2) {
      const a = positioned[0];
      const b = positioned[1];
      const pad = 10;
      const overlapX = (a.w + b.w) / 2 + pad - Math.abs(b.labelX - a.labelX);
      const overlapY = (a.h + b.h) / 2 + pad - Math.abs(b.labelY - a.labelY);
      if (overlapX > 0 && overlapY > 0) {
        let sx = b.labelX - a.labelX;
        let sy = b.labelY - a.labelY;
        const slen = Math.hypot(sx, sy);
        if (slen < 0.001) {
          sx = b.ux - a.ux;
          sy = b.uy - a.uy;
        }
        const nlen = Math.hypot(sx, sy);
        if (nlen > 0.001) {
          sx /= nlen;
          sy /= nlen;
        } else {
          sx = 1;
          sy = 0;
        }
        const pushX = Math.abs(sx) > 0.01 ? overlapX / Math.abs(sx) : Infinity;
        const pushY = Math.abs(sy) > 0.01 ? overlapY / Math.abs(sy) : Infinity;
        const push = Math.min(pushX, pushY) * 0.5 + 1;
        a.labelX -= sx * push;
        a.labelY -= sy * push;
        b.labelX += sx * push;
        b.labelY += sy * push;
      }
    }

    const leaderFeatures: GeoJSON.Feature<GeoJSON.LineString>[] = [];
    const dotFeatures: GeoJSON.Feature<GeoJSON.Point>[] = [];

    for (const p of positioned) {
      const labelLngLat = map.unproject([p.labelX, p.labelY]);
      p.s.marker.setLngLat(labelLngLat);
      leaderFeatures.push({
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: [p.bestPt, [labelLngLat.lng, labelLngLat.lat]],
        },
      });
      dotFeatures.push({
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'Point',
          coordinates: p.bestPt,
        },
      });
    }

    const leaderSrc = map.getSource('target-leaders') as GeoJSONSource | undefined;
    if (leaderSrc) {
      leaderSrc.setData({ type: 'FeatureCollection', features: leaderFeatures });
    }
    const dotSrc = map.getSource('target-leader-dots') as GeoJSONSource | undefined;
    if (dotSrc) {
      dotSrc.setData({ type: 'FeatureCollection', features: dotFeatures });
    }
  };

  syncOverlayLayers.current = () => {
    const map = mapRef.current;
    const data = geomDataRef.current;
    if (!map || !data || !styleReadyRef.current) return;

    const lineColor = isWonRef.current ? '#16a34a' : '#c92a2a';
    const accentStroke = isWonRef.current ? '#15803d' : '#c92a2a';
    const isDark = themeRef.current === 'dark' || mapStyleRef.current === 'satellite';

    const borderFC: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: {}, geometry: data.geometry }],
    };
    const stubsFC: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features:
        unlockedHintsRef.current >= 2
          ? data.contextStubs.map((coords) => ({
              type: 'Feature' as const,
              properties: {},
              geometry: { type: 'LineString' as const, coordinates: coords },
            }))
          : [],
    };

    const upsertSource = (id: string, fc: GeoJSON.FeatureCollection) => {
      const existing = map.getSource(id) as GeoJSONSource | undefined;
      if (existing) {
        existing.setData(fc);
      } else {
        map.addSource(id, { type: 'geojson', data: fc });
      }
    };

    upsertSource('target-stubs', stubsFC);
    upsertSource('target-border', borderFC);
    upsertSource('target-leaders', { type: 'FeatureCollection', features: [] });
    upsertSource('target-leader-dots', { type: 'FeatureCollection', features: [] });

    if (!map.getLayer('target-stubs-line')) {
      map.addLayer({
        id: 'target-stubs-line',
        type: 'line',
        source: 'target-stubs',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': isDark ? '#d4d4d8' : '#71717a',
          'line-width': 1.5,
          'line-dasharray': [3, 4],
          'line-opacity': 0.65,
        },
      });
    } else {
      map.setPaintProperty('target-stubs-line', 'line-color', isDark ? '#d4d4d8' : '#71717a');
    }

    if (!map.getLayer('target-border-glow')) {
      map.addLayer({
        id: 'target-border-glow',
        type: 'line',
        source: 'target-border',
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
          visibility: matchedVectorBorderRef.current ? 'none' : 'visible',
        },
        paint: {
          'line-color': lineColor,
          'line-width': 9,
          'line-opacity': 0.28,
          'line-blur': 2,
        },
      });
    } else {
      map.setPaintProperty('target-border-glow', 'line-color', lineColor);
      map.setLayoutProperty(
        'target-border-glow',
        'visibility',
        matchedVectorBorderRef.current ? 'none' : 'visible'
      );
    }

    if (!map.getLayer('target-border-line')) {
      map.addLayer({
        id: 'target-border-line',
        type: 'line',
        source: 'target-border',
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
          visibility: matchedVectorBorderRef.current ? 'none' : 'visible',
        },
        paint: {
          'line-color': lineColor,
          'line-width': 3.25,
          'line-opacity': 1,
        },
      });
    } else {
      map.setPaintProperty('target-border-line', 'line-color', lineColor);
      map.setLayoutProperty(
        'target-border-line',
        'visibility',
        matchedVectorBorderRef.current ? 'none' : 'visible'
      );
    }

    // Exact vector highlight on OpenFreeMap's boundary layer when adm0_l/adm0_r match
    const pairFilter = vectorPairFilterRef.current;
    if (pairFilter && map.getSource('openmaptiles')) {
      if (!map.getLayer('atlas-target-border-glow')) {
        map.addLayer({
          id: 'atlas-target-border-glow',
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'boundary',
          filter: pairFilter,
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': lineColor,
            'line-width': 9,
            'line-opacity': 0.3,
            'line-blur': 2,
          },
        });
      } else {
        map.setFilter('atlas-target-border-glow', pairFilter);
        map.setPaintProperty('atlas-target-border-glow', 'line-color', lineColor);
      }
      if (!map.getLayer('atlas-target-border-line')) {
        map.addLayer({
          id: 'atlas-target-border-line',
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'boundary',
          filter: pairFilter,
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': lineColor,
            'line-width': 3.25,
            'line-opacity': 1,
          },
        });
      } else {
        map.setFilter('atlas-target-border-line', pairFilter);
        map.setPaintProperty('atlas-target-border-line', 'line-color', lineColor);
      }
    }

    if (!map.getLayer('target-leader-lines')) {
      map.addLayer({
        id: 'target-leader-lines',
        type: 'line',
        source: 'target-leaders',
        paint: {
          'line-color': accentStroke,
          'line-width': 1.5,
          'line-dasharray': [3, 4],
          'line-opacity': 0.85,
        },
      });
    } else {
      map.setPaintProperty('target-leader-lines', 'line-color', accentStroke);
    }

    if (!map.getLayer('target-leader-dots-layer')) {
      map.addLayer({
        id: 'target-leader-dots-layer',
        type: 'circle',
        source: 'target-leader-dots',
        paint: {
          'circle-radius': 3.5,
          'circle-color': accentStroke,
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#ffffff',
        },
      });
    } else {
      map.setPaintProperty('target-leader-dots-layer', 'circle-color', accentStroke);
    }

    // Clear and re-add endpoint & country side markers
    for (const m of markersRef.current) m.remove();
    markersRef.current = [];
    sideMarkersRef.current = [];

    for (const ep of data.endpoints) {
      const m = new Marker({
        element: createEndpointElement(ep.type, isDark),
        anchor: 'center',
      })
        .setLngLat(ep.coordinates)
        .addTo(map);
      markersRef.current.push(m);
    }

    const variant: 'solved' | 'missed' = isWonRef.current ? 'solved' : 'missed';
    const addSide = (name: string, anchor: [number, number], defaultBorderPt: [number, number]) => {
      const el = createBadgeElement(name, variant);
      const m = new Marker({
        element: el,
        anchor: 'center',
      })
        .setLngLat(anchor)
        .addTo(map);
      markersRef.current.push(m);
      sideMarkersRef.current.push({ marker: m, el, anchor, defaultBorderPt });
    };

    if (border.sideAAnchor && sideADefaultPtRef.current) {
      addSide(border.countryA.name, border.sideAAnchor, sideADefaultPtRef.current);
    }
    if (border.sideBAnchor && sideBDefaultPtRef.current) {
      addSide(border.countryB.name, border.sideBAnchor, sideBDefaultPtRef.current);
    }

    syncSideLabels.current();
  };

  // Initialize MapLibre GL map once loadedStyle is ready
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !loadedStyle || mapRef.current) return;

    const initialStyle = buildRevealStyle(
      loadedStyle.style,
      loadedStyle.theme,
      mapStyleRef.current
    );
    const map = new MapLibreMap({
      container: el,
      style: initialStyle,
      center: border.midpoint,
      zoom: 5,
      minZoom: 1.5,
      maxZoom: 17,
      dragPan: true,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      attributionControl: false,
      fadeDuration: 150,
    });
    map.touchZoomRotate.disableRotation();

    // Recover dragPan if the mouse button is released outside the map container
    // (workaround for maplibre-gl v6.23 missing mouseupWindow binding on mousePan)
    const handleWindowMouseUp = (e: MouseEvent) => {
      if (e.target instanceof Node && !el.contains(e.target) && map.dragPan.isActive()) {
        map.dragPan.disable();
        map.dragPan.enable();
      }
    };
    window.addEventListener('mouseup', handleWindowMouseUp);

    const fitReveal = () => {
      const bounds = borderBoundsRef.current;
      if (!bounds || fittedRef.current) return;
      fittedRef.current = true;
      map.fitBounds(bounds as LngLatBoundsLike, {
        padding: { top: 48, bottom: 48, left: 48, right: 48 },
        animate: false,
      });
      requestAnimationFrame(() => {
        if (!mapRef.current) return;
        map.fitBounds(bounds as LngLatBoundsLike, {
          padding: getRevealPadding(map),
          duration: 900,
          maxZoom: 8.5,
        });
      });
    };

    // Hide the Natural Earth fallback line once OpenFreeMap supplies an exact matching pair
    const checkVectorMatch = () => {
      const pf = vectorPairFilterRef.current;
      if (!pf || !styleReadyRef.current || !map.getSource('openmaptiles')) return;
      if (matchedVectorBorderRef.current) return;
      const matches = map.querySourceFeatures('openmaptiles', {
        sourceLayer: 'boundary',
        filter: pf,
      });
      if (matches.length > 0) {
        matchedVectorBorderRef.current = true;
        if (map.getLayer('target-border-glow')) {
          map.setLayoutProperty('target-border-glow', 'visibility', 'none');
        }
        if (map.getLayer('target-border-line')) {
          map.setLayoutProperty('target-border-line', 'visibility', 'none');
        }
      }
    };

    map.on('style.load', () => {
      styleReadyRef.current = true;
      matchedVectorBorderRef.current = false;
      syncOverlayLayers.current();
      fitReveal();
    });

    map.on('idle', checkVectorMatch);

    let raf = 0;
    const scheduleSideUpdate = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        syncSideLabels.current();
      });
    };

    map.on('move', scheduleSideUpdate);
    map.on('resize', scheduleSideUpdate);

    const resizeObserver = new ResizeObserver(() => map.resize());
    resizeObserver.observe(el);

    mapRef.current = map;
    prevStyleKeyRef.current = `${loadedStyle.theme}-${mapStyleRef.current}`;

    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('mouseup', handleWindowMouseUp);
      resizeObserver.disconnect();
      for (const m of markersRef.current) m.remove();
      markersRef.current = [];
      sideMarkersRef.current = [];
      map.remove();
      mapRef.current = null;
      fittedRef.current = false;
      styleReadyRef.current = false;
      matchedVectorBorderRef.current = false;
      prevStyleKeyRef.current = null;
    };
  }, [loadedStyle, border.midpoint]);

  // Update style cleanly when matching theme style or Map/Satellite toggle changes
  const prevStyleKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedStyle || loadedStyle.theme !== theme) return;
    const nextKey = `${loadedStyle.theme}-${mapStyle}`;
    if (prevStyleKeyRef.current === nextKey) return;
    prevStyleKeyRef.current = nextKey;
    styleReadyRef.current = false;
    matchedVectorBorderRef.current = false;

    map.setStyle(buildRevealStyle(loadedStyle.style, loadedStyle.theme, mapStyle), {
      diff: false,
    });
  }, [loadedStyle, theme, mapStyle]);

  // Sync overlay if border geometry arrives after map initialization
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geomData) return;
    if (styleReadyRef.current) {
      syncOverlayLayers.current();
      if (!fittedRef.current && borderBounds) {
        fittedRef.current = true;
        map.fitBounds(borderBounds as LngLatBoundsLike, {
          padding: getRevealPadding(map),
          duration: 900,
          maxZoom: 8.5,
        });
      }
    }
  }, [geomData, borderBounds, isWon, unlockedHints]);

  const handleZoomIn = () => mapRef.current?.zoomIn({ duration: 180 });
  const handleZoomOut = () => mapRef.current?.zoomOut({ duration: 180 });
  const handleReset = () => {
    const map = mapRef.current;
    if (!map || !borderBounds) return;
    map.fitBounds(borderBounds as LngLatBoundsLike, {
      padding: getRevealPadding(map),
      duration: 500,
      maxZoom: 8.5,
    });
  };

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" />

      {!loadedStyle && (
        <div className="absolute inset-0 z-[999] flex items-center justify-center pointer-events-none">
          <span className="text-xs text-[var(--muted)]">
            {styleError ? 'Could not load map tiles.' : 'Loading map…'}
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

      {/* Map / Satellite toggle */}
      <div className="absolute top-3 right-3 z-[1000] flex items-center rounded-md border border-[var(--border)] bg-[var(--surface)]/95 p-0.5 text-[11px] font-medium backdrop-blur-sm">
        <button
          type="button"
          onClick={() => setMapStyle('canvas')}
          className={`px-2.5 py-1 rounded-[4px] transition-colors cursor-pointer ${
            mapStyle === 'canvas'
              ? 'bg-[var(--ink)] text-[var(--bg)]'
              : 'text-[var(--muted)] hover:text-[var(--ink)]'
          }`}
        >
          Map
        </button>
        <button
          type="button"
          onClick={() => setMapStyle('satellite')}
          className={`px-2.5 py-1 rounded-[4px] transition-colors cursor-pointer ${
            mapStyle === 'satellite'
              ? 'bg-[var(--ink)] text-[var(--bg)]'
              : 'text-[var(--muted)] hover:text-[var(--ink)]'
          }`}
        >
          Satellite
        </button>
      </div>

      {/* Compact attribution */}
      <div className="absolute bottom-2 left-2.5 z-[1000] px-1.5 py-0.5 rounded bg-[var(--surface)]/75 text-[9px] text-[var(--muted)] pointer-events-auto select-none backdrop-blur-sm">
        {mapStyle === 'satellite' ? (
          <>
            © <a href="https://www.esri.com/" target="_blank" rel="noreferrer" className="hover:underline">Esri</a> ·{' '}
          </>
        ) : null}
        © <a href="https://openfreemap.org/" target="_blank" rel="noreferrer" className="hover:underline">OpenFreeMap</a> ·{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="hover:underline">OSM</a>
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

export default RevealMap;
