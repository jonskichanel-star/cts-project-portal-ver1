import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  MapPin,
  Navigation,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  Compass,
  ExternalLink,
  Layers,
  Crosshair,
  Flag,
  Route as RouteIcon,
  Eye,
  RotateCcw,
  FileCode2,
  X,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { KmlPlacemark, KmlRouteSegment, TelecomProject } from '../types';
import { SABAH_DISTRICT_COORDINATES } from '../data/sabahDistricts';
import {
  GeoPoint,
  SABAH_MAP_BOUNDS,
  SABAH_MAINLAND_COORDS,
  SABAH_ISLANDS_COORDS,
  SABAH_CORRIDORS,
  latLngToSabahXY,
  sabahXYToLatLng,
  calculateDistanceKm,
  formatDistanceSpan,
  getGoogleMapsRouteUrl
} from '../utils/geo';

interface SabahMapProps {
  mode: 'fleet' | 'picker' | 'single' | 'route';
  // Fleet / Single mode props
  projects?: TelecomProject[];
  selectedProjectId?: string | null;
  onSelectProject?: (project: TelecomProject) => void;
  onOpenProjectDetails?: (project: TelecomProject) => void;
  // Picker / Route mode props
  startPoint?: GeoPoint | null;
  endPoint?: GeoPoint | null;
  kmlRoutes?: KmlRouteSegment[];
  kmlPlacemarks?: KmlPlacemark[];
  kmlFileName?: string;
  kmlTotalDistanceKm?: number | null;
  routeFocusTrigger?: number;
  activePickTarget?: 'start' | 'end' | 'pan';
  onChangePickTarget?: (target: 'start' | 'end' | 'pan') => void;
  onPickCoordinate?: (target: 'start' | 'end', point: GeoPoint) => void;
  heightClass?: string;
  title?: string;
  subtitle?: string;
}

const MAJOR_HUB_DISTRICTS = new Set([
  'Kota Kinabalu',
  'Penampang',
  'Tuaran',
  'Kota Belud',
  'Kudat',
  'Ranau',
  'Keningau',
  'Beaufort',
  'Sipitang',
  'Sandakan',
  'Telupid',
  'Lahad Datu',
  'Semporna',
  'Tawau'
]);

const MIN_ZOOM = 1;
const MAX_ZOOM = 800;

function coordsToSvgPath(coords: [number, number][], close = true): string {
  if (coords.length === 0) return '';
  const pts = coords.map(([lat, lng]) => {
    const { x, y } = latLngToSabahXY(lat, lng);
    return `${x.toFixed(3)},${y.toFixed(3)}`;
  });
  return `M ${pts.join(' L ')}${close ? ' Z' : ''}`;
}

function geoPointsToSvgPath(points: GeoPoint[]): string {
  if (points.length === 0) return '';
  const pts = points.map((pt) => {
    const { x, y } = latLngToSabahXY(pt.lat, pt.lng);
    return `${x.toFixed(5)},${y.toFixed(5)}`;
  });
  return `M ${pts.join(' L ')}`;
}

function formatZoomLabel(z: number): string {
  if (z >= 100) return `${Math.round(z)}×`;
  if (z >= 10) return `${z.toFixed(1)}×`;
  return `${z.toFixed(1)}×`;
}

export function getProjectStartEnd(project: TelecomProject): {
  start: GeoPoint;
  end: GeoPoint;
  hasDistinctEnd: boolean;
} {
  const districtFallback = SABAH_DISTRICT_COORDINATES[project.region] || { lat: 5.9804, lng: 116.0735 };
  const start = project.startCoordinates || project.coordinates || districtFallback;
  const end = project.endCoordinates || {
    lat: Number((start.lat + 0.022).toFixed(4)),
    lng: Number((start.lng + 0.026).toFixed(4))
  };
  const hasDistinctEnd =
    Math.abs(start.lat - end.lat) > 0.0001 || Math.abs(start.lng - end.lng) > 0.0001;
  return { start, end, hasDistinctEnd };
}

function getStatusColor(status: TelecomProject['status']): {
  stroke: string;
  fill: string;
  badge: string;
} {
  switch (status) {
    case 'Critical Overdue':
      return {
        stroke: '#e11d48',
        fill: '#f43f5e',
        badge: 'bg-rose-100 text-rose-800 border-rose-200'
      };
    case 'Delayed':
      return {
        stroke: '#d97706',
        fill: '#f59e0b',
        badge: 'bg-amber-100 text-amber-800 border-amber-200'
      };
    case 'Completed':
      return {
        stroke: '#059669',
        fill: '#10b981',
        badge: 'bg-emerald-100 text-emerald-800 border-emerald-200'
      };
    default:
      return {
        stroke: '#2563eb',
        fill: '#3b82f6',
        badge: 'bg-blue-100 text-blue-800 border-blue-200'
      };
  }
}

export const SabahMap: React.FC<SabahMapProps> = ({
  mode,
  projects = [],
  selectedProjectId = null,
  onSelectProject,
  onOpenProjectDetails,
  startPoint,
  endPoint,
  kmlRoutes = [],
  kmlPlacemarks = [],
  kmlFileName,
  kmlTotalDistanceKm = null,
  routeFocusTrigger,
  activePickTarget = 'start',
  onChangePickTarget,
  onPickCoordinate,
  heightClass = 'h-[420px]',
  title,
  subtitle
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const mapUid = useId().replace(/:/g, '');

  // Expanded full-screen modal state & fleet card collapse state
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [isMapHidden, setIsMapHidden] = useState<boolean>(false);
  const canHideMap = mode === 'fleet' && !isExpanded;

  // ViewBox zoom/pan state inside SVG coordinate space (0..880, 0..700)
  const [zoom, setZoom] = useState<number>(1);
  const [center, setCenter] = useState<{ x: number; y: number }>({
    x: SABAH_MAP_BOUNDS.width / 2,
    y: SABAH_MAP_BOUNDS.height / 2
  });
  const [isDragging, setIsDragging] = useState(false);
  const [dragMoved, setDragMoved] = useState(false);
  const dragStartRef = useRef<{ clientX: number; clientY: number; centerX: number; centerY: number } | null>(null);

  const [showAllDistricts, setShowAllDistricts] = useState<boolean>(false);
  const [hoveredProjectId, setHoveredProjectId] = useState<string | null>(null);
  const [cursorLatLng, setCursorLatLng] = useState<GeoPoint | null>(null);

  // Lock background page scroll & support Escape key when map is expanded
  useEffect(() => {
    if (!isExpanded) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsExpanded(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isExpanded]);

  // Memoized Sabah landmass SVG paths
  const mainlandPath = useMemo(() => coordsToSvgPath(SABAH_MAINLAND_COORDS, true), []);
  const islandPaths = useMemo(() => SABAH_ISLANDS_COORDS.map((isl) => coordsToSvgPath(isl, true)), []);
  const corridorPaths = useMemo(() => SABAH_CORRIDORS.map((c) => coordsToSvgPath(c, false)), []);

  // Compute current SVG viewBox
  const viewBox = useMemo(() => {
    const vw = SABAH_MAP_BOUNDS.width / zoom;
    const vh = SABAH_MAP_BOUNDS.height / zoom;
    const minX = Math.max(-100, Math.min(SABAH_MAP_BOUNDS.width + 100 - vw, center.x - vw / 2));
    const minY = Math.max(-100, Math.min(SABAH_MAP_BOUNDS.height + 100 - vh, center.y - vh / 2));
    return { minX, minY, vw, vh };
  }, [zoom, center]);

  // Keep latest viewport values in ref for smooth, non-passive native wheel listener
  const viewportStateRef = useRef({ zoom, center, viewBox });
  viewportStateRef.current = { zoom, center, viewBox };

  // Scale factor so markers, route strokes & labels stay crisp at every zoom (1x to 800x)
  const invScale = zoom <= 4 ? 1 / Math.pow(zoom, 0.82) : (1 / Math.pow(4, 0.82)) * (4 / zoom);

  const handleResetView = () => {
    setZoom(1);
    setCenter({
      x: SABAH_MAP_BOUNDS.width / 2,
      y: SABAH_MAP_BOUNDS.height / 2
    });
  };

  const allKmlPoints = useMemo<GeoPoint[]>(() => {
    const pts: GeoPoint[] = [];
    kmlRoutes.forEach((seg) => {
      if (Array.isArray(seg.points)) {
        seg.points.forEach((p) => pts.push(p));
      }
    });
    kmlPlacemarks.forEach((pm) => {
      pts.push({ lat: pm.lat, lng: pm.lng });
    });
    return pts;
  }, [kmlRoutes, kmlPlacemarks]);

  const hasKmlGeometry = kmlRoutes.length > 0 || kmlPlacemarks.length > 0;

  const handleFocusBounds = (points: GeoPoint[]) => {
    if (!points || points.length === 0) return;
    if (points.length === 1) {
      const xy = latLngToSabahXY(points[0].lat, points[0].lng);
      setCenter(xy);
      setZoom(16);
      return;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    points.forEach((p) => {
      const xy = latLngToSabahXY(p.lat, p.lng);
      if (xy.x < minX) minX = xy.x;
      if (xy.x > maxX) maxX = xy.x;
      if (xy.y < minY) minY = xy.y;
      if (xy.y > maxY) maxY = xy.y;
    });
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    const dx = Math.max(maxX - minX, 0.35);
    const dy = Math.max(maxY - minY, 0.35);
    const zoomX = (SABAH_MAP_BOUNDS.width * 0.64) / dx;
    const zoomY = (SABAH_MAP_BOUNDS.height * 0.62) / dy;
    const targetZoom = Math.max(1.4, Math.min(300, Math.min(zoomX, zoomY)));
    setCenter({ x: midX, y: midY });
    setZoom(Number(targetZoom.toFixed(2)));
  };

  const handleFocusPoints = (p1: GeoPoint, p2?: GeoPoint | null) => {
    if (!p2) {
      handleFocusBounds([p1]);
      return;
    }
    handleFocusBounds([p1, p2]);
  };

  useEffect(() => {
    if (routeFocusTrigger && routeFocusTrigger > 0) {
      if (allKmlPoints.length > 0) {
        handleFocusBounds(allKmlPoints);
      } else if (startPoint) {
        handleFocusPoints(startPoint, endPoint);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeFocusTrigger]);

  const clientToSvgXY = useCallback(
    (clientX: number, clientY: number, vb = viewportStateRef.current.viewBox): { x: number; y: number } | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;

      // Account for preserveAspectRatio="xMidYMid meet"
      const scaleX = rect.width / vb.vw;
      const scaleY = rect.height / vb.vh;
      const scale = Math.min(scaleX, scaleY);
      const renderedWidth = vb.vw * scale;
      const renderedHeight = vb.vh * scale;
      const offsetX = (rect.width - renderedWidth) / 2;
      const offsetY = (rect.height - renderedHeight) / 2;

      const svgX = vb.minX + (clientX - rect.left - offsetX) / scale;
      const svgY = vb.minY + (clientY - rect.top - offsetY) / scale;
      return { x: svgX, y: svgY };
    },
    []
  );

  // Zoom anchored smoothly to a specific client screen point (used by mouse wheel & double-click)
  const zoomAtClientPoint = useCallback(
    (clientX: number, clientY: number, zoomMultiplier: number) => {
      const { zoom: curZoom, center: curCenter, viewBox: curVb } = viewportStateRef.current;
      const nextZoom = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, Number((curZoom * zoomMultiplier).toFixed(3)))
      );
      if (Math.abs(nextZoom - curZoom) < 0.0001) return;

      const svgPt = clientToSvgXY(clientX, clientY, curVb);
      if (!svgPt) {
        setZoom(nextZoom);
        return;
      }

      const ratio = curZoom / nextZoom;
      const nextCenterX = svgPt.x + (curCenter.x - svgPt.x) * ratio;
      const nextCenterY = svgPt.y + (curCenter.y - svgPt.y) * ratio;

      setZoom(nextZoom);
      setCenter({
        x: Math.max(0, Math.min(SABAH_MAP_BOUNDS.width, nextCenterX)),
        y: Math.max(0, Math.min(SABAH_MAP_BOUNDS.height, nextCenterY))
      });
    },
    [clientToSvgXY]
  );

  // Attach native non-passive wheel listener so mouse scroll extra-zooms the map without scrolling the page
  useEffect(() => {
    const wrap = canvasWrapRef.current;
    if (!wrap) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      // Normalize deltaY across line/page/pixel wheel modes (desktop mouse wheel + trackpad)
      let delta = e.deltaY;
      if (e.deltaMode === 1) delta *= 32;
      else if (e.deltaMode === 2) delta *= 400;

      // Smooth exponential zoom factor; clamp extreme single-event jumps
      const clampedDelta = Math.max(-240, Math.min(240, delta));
      const sensitivity = e.ctrlKey ? 0.0085 : 0.0032;
      const factor = Math.exp(-clampedDelta * sensitivity);

      zoomAtClientPoint(e.clientX, e.clientY, factor);
    };

    wrap.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      wrap.removeEventListener('wheel', handleWheel);
    };
  }, [isExpanded, zoomAtClientPoint]);

  const handleDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (mode === 'picker' && activePickTarget !== 'pan') return;
    e.preventDefault();
    zoomAtClientPoint(e.clientX, e.clientY, e.shiftKey ? 0.5 : 2.1);
  };

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    setDragMoved(false);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      centerX: center.x,
      centerY: center.y
    };
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svgPt = clientToSvgXY(e.clientX, e.clientY);
    if (svgPt) {
      setCursorLatLng(sabahXYToLatLng(svgPt.x, svgPt.y));
    }

    if (!isDragging || !dragStartRef.current || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const dxPx = e.clientX - dragStartRef.current.clientX;
    const dyPx = e.clientY - dragStartRef.current.clientY;
    if (Math.abs(dxPx) > 4 || Math.abs(dyPx) > 4) {
      setDragMoved(true);
    }

    const scale = Math.min(rect.width / viewBox.vw, rect.height / viewBox.vh);
    const nextX = dragStartRef.current.centerX - dxPx / scale;
    const nextY = dragStartRef.current.centerY - dyPx / scale;
    setCenter({
      x: Math.max(0, Math.min(SABAH_MAP_BOUNDS.width, nextX)),
      y: Math.max(0, Math.min(SABAH_MAP_BOUNDS.height, nextY))
    });
  };

  const handleMouseUp = (e: React.MouseEvent<SVGSVGElement>) => {
    const wasMoved = dragMoved;
    setIsDragging(false);
    dragStartRef.current = null;

    // Click to pick Start/End point if in picker mode and not dragging
    if (!wasMoved && mode === 'picker' && activePickTarget !== 'pan' && onPickCoordinate) {
      const svgPt = clientToSvgXY(e.clientX, e.clientY);
      if (svgPt) {
        const picked = sabahXYToLatLng(svgPt.x, svgPt.y);
        onPickCoordinate(activePickTarget, picked);
      }
    }
  };

  const activeProject = useMemo(() => {
    const idToShow = hoveredProjectId || selectedProjectId;
    if (!idToShow) return null;
    return projects.find((p) => p.id === idToShow) || null;
  }, [hoveredProjectId, selectedProjectId, projects]);

  const pickerDistanceKm = useMemo(() => {
    if (!startPoint || !endPoint) return null;
    return calculateDistanceKm(startPoint, endPoint);
  }, [startPoint, endPoint]);

  // Adaptive Lat/Lng Grid Lines that subdivide cleanly during extra zoom (1x -> 800x)
  const { latGridLines, lngGridLines, gridDecimals } = useMemo(() => {
    let step = 0.5;
    let decimals = 1;
    if (zoom >= 260) {
      step = 0.001;
      decimals = 3;
    } else if (zoom >= 110) {
      step = 0.0025;
      decimals = 4;
    } else if (zoom >= 45) {
      step = 0.005;
      decimals = 3;
    } else if (zoom >= 18) {
      step = 0.02;
      decimals = 2;
    } else if (zoom >= 7) {
      step = 0.05;
      decimals = 2;
    } else if (zoom >= 2.5) {
      step = 0.2;
      decimals = 1;
    } else {
      step = 0.5;
      decimals = 1;
    }

    const topLeft = sabahXYToLatLng(viewBox.minX, viewBox.minY);
    const botRight = sabahXYToLatLng(viewBox.minX + viewBox.vw, viewBox.minY + viewBox.vh);
    const minLatVis = Math.max(SABAH_MAP_BOUNDS.minLat - 0.5, botRight.lat - step);
    const maxLatVis = Math.min(SABAH_MAP_BOUNDS.maxLat + 0.5, topLeft.lat + step);
    const minLngVis = Math.max(SABAH_MAP_BOUNDS.minLng - 0.5, topLeft.lng - step);
    const maxLngVis = Math.min(SABAH_MAP_BOUNDS.maxLng + 0.5, botRight.lng + step);

    const lats: number[] = [];
    const startLat = Math.floor(minLatVis / step) * step;
    for (let v = startLat; v <= maxLatVis + step * 0.01 && lats.length < 24; v += step) {
      lats.push(Number(v.toFixed(5)));
    }

    const lngs: number[] = [];
    const startLng = Math.floor(minLngVis / step) * step;
    for (let v = startLng; v <= maxLngVis + step * 0.01 && lngs.length < 24; v += step) {
      lngs.push(Number(v.toFixed(5)));
    }

    return { latGridLines: lats, lngGridLines: lngs, gridDecimals: decimals };
  }, [zoom, viewBox]);

  // Live metric scale bar (km / m) based on current zoom
  const scaleBar = useMemo(() => {
    // 1 degree lng at Sabah (~5.8°N) ≈ 110.75 km; 880 SVG units spans 4.4° lng => ~487.3 km
    const kmPerSvgUnit = ((SABAH_MAP_BOUNDS.maxLng - SABAH_MAP_BOUNDS.minLng) * 110.75) / SABAH_MAP_BOUNDS.width;
    const approxVisibleKm = viewBox.vw * kmPerSvgUnit;
    const targetKm = approxVisibleKm * 0.16;
    const niceStepsKm = [100, 50, 20, 10, 5, 2, 1, 0.5, 0.25, 0.2, 0.1, 0.05, 0.02, 0.01];
    const chosenKm = niceStepsKm.find((s) => s <= targetKm) ?? 0.01;
    const label = chosenKm >= 1 ? `${chosenKm} km` : `${Math.round(chosenKm * 1000)} m`;
    const widthPct = Math.max(4, Math.min(28, (chosenKm / approxVisibleKm) * 100));
    return { label, widthPct };
  }, [viewBox.vw]);

  const seaGradId = `sabahSeaGrad-${mapUid}`;
  const landGradId = `sabahLandGrad-${mapUid}`;
  const landShadowId = `landShadow-${mapUid}`;

  const mapContent = (
    <div
      className={`bg-white flex flex-col overflow-hidden ${
        isExpanded
          ? 'w-full h-full rounded-2xl border border-slate-700/80 shadow-2xl'
          : 'rounded-2xl border border-slate-200 shadow-xs'
      }`}
    >
      {/* Header Bar */}
      <div
        className={`px-4 py-3 bg-slate-50 flex flex-wrap items-center justify-between gap-2 ${
          !isMapHidden ? 'border-b border-slate-200' : ''
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-blue-600 shrink-0" />
            <h3 className="text-sm font-bold text-slate-900 truncate">
              {title || (mode === 'picker' ? 'Sabah Geographic Route Map (Start → End GPS)' : 'Sabah Live Network & Route Map')}
            </h3>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              WGS84 Sabah
            </span>
          </div>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5 truncate">{subtitle}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {mode === 'picker' && onChangePickTarget && (
            <div className="flex items-center bg-slate-200/80 p-0.5 rounded-lg mr-1">
              <button
                type="button"
                onClick={() => onChangePickTarget('start')}
                className={`px-2 py-1 rounded-md font-semibold flex items-center gap-1 transition-all ${
                  activePickTarget === 'start'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Crosshair className="w-3 h-3" />
                <span>Set Start Pin</span>
              </button>
              <button
                type="button"
                onClick={() => onChangePickTarget('end')}
                className={`px-2 py-1 rounded-md font-semibold flex items-center gap-1 transition-all ${
                  activePickTarget === 'end'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Flag className="w-3 h-3" />
                <span>Set End Pin</span>
              </button>
              <button
                type="button"
                onClick={() => onChangePickTarget('pan')}
                className={`px-2 py-1 rounded-md font-semibold transition-all ${
                  activePickTarget === 'pan'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pan
              </button>
            </div>
          )}

          {(mode === 'picker' || mode === 'route') && (hasKmlGeometry || startPoint) && (
            <>
              <button
                type="button"
                onClick={() => {
                  if (allKmlPoints.length > 0) {
                    handleFocusBounds(allKmlPoints);
                  } else if (startPoint) {
                    handleFocusPoints(startPoint, endPoint);
                  }
                }}
                className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 font-semibold flex items-center gap-1"
                title={hasKmlGeometry ? 'Zoom to uploaded KML route' : 'Zoom to route location'}
              >
                <RouteIcon className="w-3 h-3" />
                <span>{hasKmlGeometry ? 'Focus KML Route' : 'Focus Area'}</span>
              </button>
              {startPoint && endPoint && (
                <a
                  href={getGoogleMapsRouteUrl(startPoint, endPoint)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 font-semibold flex items-center gap-1"
                  title="Open route endpoints in Google Maps"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Google Maps</span>
                </a>
              )}
            </>
          )}

          {mode !== 'picker' && mode !== 'route' && selectedProjectId && (() => {
            const p = projects.find((item) => item.id === selectedProjectId);
            if (!p) return null;
            const { start, end } = getProjectStartEnd(p);
            const projKmlPts: GeoPoint[] = [
              ...(p.kmlRoutes ? p.kmlRoutes.flatMap((r) => r.points || []) : []),
              ...(p.kmlRoutePoints || []),
              ...(p.kmlPlacemarks ? p.kmlPlacemarks.map((pm) => ({ lat: pm.lat, lng: pm.lng })) : [])
            ];
            return (
              <button
                type="button"
                onClick={() => {
                  if (projKmlPts.length > 0) {
                    handleFocusBounds(projKmlPts);
                  } else {
                    handleFocusPoints(start, end);
                  }
                }}
                className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 font-semibold flex items-center gap-1"
              >
                <RouteIcon className="w-3 h-3" />
                <span>Focus {p.code}</span>
              </button>
            );
          })()}

          {!isMapHidden && (
            <>
              <button
                type="button"
                onClick={() => setShowAllDistricts((v) => !v)}
                className={`px-2.5 py-1 rounded-lg border font-semibold transition-colors flex items-center gap-1 ${
                  showAllDistricts
                    ? 'bg-slate-800 text-white border-slate-800'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
                title="Toggle all 27 Sabah district labels"
              >
                <Layers className="w-3 h-3" />
                <span className="hidden sm:inline">27 Districts</span>
              </button>

              <div className="flex items-center bg-white border border-slate-200 rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Number((z * 1.65).toFixed(2))))}
                  className="p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 border-r border-slate-200 cursor-pointer"
                  title="Zoom In (or scroll mouse wheel up)"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <span
                  className="px-2 py-1 text-[11px] font-mono font-bold text-slate-700 bg-slate-50 border-r border-slate-200 tabular-nums select-none min-w-[46px] text-center"
                  title="Current zoom level (scroll mouse wheel for extra zoom up to 800×)"
                >
                  {formatZoomLabel(zoom)}
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Number((z / 1.65).toFixed(2))))}
                  className="p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 border-r border-slate-200 cursor-pointer"
                  title="Zoom Out (or scroll mouse wheel down)"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleResetView}
                  className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 flex items-center gap-1 cursor-pointer"
                  title="Reset view to full Sabah state"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span className="hidden sm:inline">Sabah</span>
                </button>
              </div>
            </>
          )}

          {!isMapHidden && (
            <button
              id="btn-sabah-map-expand"
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              className={`px-2.5 py-1 rounded-lg border font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                isExpanded
                  ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                  : 'bg-teal-600 text-white border-teal-600 hover:bg-teal-700 shadow-2xs'
              }`}
              title={isExpanded ? 'Collapse map (Esc)' : 'Expand map to full screen for detailed route inspection'}
            >
              {isExpanded ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Collapse Map</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Expand Map</span>
                </>
              )}
            </button>
          )}

          {canHideMap && (
            <button
              id="btn-sabah-map-hide"
              type="button"
              onClick={() => setIsMapHidden((prev) => !prev)}
              aria-expanded={!isMapHidden}
              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <span>{isMapHidden ? 'Show Map' : 'Hide'}</span>
              {isMapHidden ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          {isExpanded && (
            <button
              type="button"
              onClick={() => setIsExpanded(false)}
              aria-label="Close expanded map"
              title="Close (Esc)"
              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive SVG Map Canvas */}
      {!isMapHidden && (
      <div
        ref={canvasWrapRef}
        className={`relative w-full ${
          isExpanded ? 'flex-1 min-h-0' : heightClass
        } bg-sky-50 overflow-hidden select-none overscroll-contain`}
      >
        <svg
          ref={svgRef}
          viewBox={`${viewBox.minX} ${viewBox.minY} ${viewBox.vw} ${viewBox.vh}`}
          preserveAspectRatio="xMidYMid meet"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onDoubleClick={handleDoubleClick}
          onMouseLeave={() => {
            setIsDragging(false);
            setCursorLatLng(null);
          }}
          className={`w-full h-full ${
            mode === 'picker' && activePickTarget !== 'pan'
              ? 'cursor-crosshair'
              : isDragging
              ? 'cursor-grabbing'
              : 'cursor-grab'
          }`}
        >
          <defs>
            <linearGradient id={seaGradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#dbeafe" />
              <stop offset="50%" stopColor="#e0f2fe" />
              <stop offset="100%" stopColor="#cffafe" />
            </linearGradient>
            <linearGradient id={landGradId} x1="0" y1="0" x2="0.8" y2="1">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="100%" stopColor="#ecfdf5" />
            </linearGradient>
            <filter id={landShadowId} x="-5%" y="-5%" width="110%" height="110%">
              <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#0f172a" floodOpacity="0.12" />
            </filter>
          </defs>

          {/* Sea Background */}
          <rect
            x={-200}
            y={-200}
            width={SABAH_MAP_BOUNDS.width + 400}
            height={SABAH_MAP_BOUNDS.height + 400}
            fill={`url(#${seaGradId})`}
          />

          {/* Adaptive Graticule Lat/Lng Grid (subdivides automatically at extra zoom) */}
          {latGridLines.map((lat) => {
            const { y } = latLngToSabahXY(lat, 115.05);
            return (
              <g key={`lat-${lat}`}>
                <line
                  x1={-100}
                  y1={y}
                  x2={SABAH_MAP_BOUNDS.width + 100}
                  y2={y}
                  stroke="#93c5fd"
                  strokeOpacity={0.38}
                  strokeWidth={0.8 * invScale}
                  strokeDasharray={`${4 * invScale} ${4 * invScale}`}
                />
                <text
                  x={viewBox.minX + 10 * invScale}
                  y={y - 4 * invScale}
                  fontSize={8.5 * invScale}
                  fill="#0284c7"
                  opacity={0.75}
                  fontFamily="monospace"
                >
                  {lat.toFixed(gridDecimals)}°N
                </text>
              </g>
            );
          })}
          {lngGridLines.map((lng) => {
            const { x } = latLngToSabahXY(7.45, lng);
            return (
              <g key={`lng-${lng}`}>
                <line
                  x1={x}
                  y1={-100}
                  x2={x}
                  y2={SABAH_MAP_BOUNDS.height + 100}
                  stroke="#93c5fd"
                  strokeOpacity={0.38}
                  strokeWidth={0.8 * invScale}
                  strokeDasharray={`${4 * invScale} ${4 * invScale}`}
                />
                <text
                  x={x + 4 * invScale}
                  y={viewBox.minY + viewBox.vh - 10 * invScale}
                  fontSize={8.5 * invScale}
                  fill="#0284c7"
                  opacity={0.75}
                  fontFamily="monospace"
                >
                  {lng.toFixed(gridDecimals)}°E
                </text>
              </g>
            );
          })}

          {/* Sea Labels */}
          <text x={115} y={135} fontSize={12 * invScale} fill="#0369a1" opacity={0.45} fontWeight={700} letterSpacing={2}>
            SOUTH CHINA SEA
          </text>
          <text x={600} y={95} fontSize={12 * invScale} fill="#0369a1" opacity={0.45} fontWeight={700} letterSpacing={2}>
            SULU SEA
          </text>
          <text x={715} y={585} fontSize={12 * invScale} fill="#0369a1" opacity={0.45} fontWeight={700} letterSpacing={2}>
            CELEBES SEA
          </text>

          {/* Sabah Mainland & Islands */}
          <g filter={`url(#${landShadowId})`}>
            <path
              d={mainlandPath}
              fill={`url(#${landGradId})`}
              stroke="#64748b"
              strokeWidth={1.6 * invScale}
              strokeLinejoin="round"
            />
            {islandPaths.map((d, idx) => (
              <path
                key={`isl-${idx}`}
                d={d}
                fill={`url(#${landGradId})`}
                stroke="#64748b"
                strokeWidth={1.3 * invScale}
                strokeLinejoin="round"
              />
            ))}
          </g>

          {/* State Watermark Label */}
          <text
            x={420}
            y={380}
            textAnchor="middle"
            fontSize={28 * invScale}
            fontWeight={900}
            fill="#0f172a"
            opacity={0.055}
            letterSpacing={10}
          >
            SABAH
          </text>

          {/* Trunk Highway / Fiber Corridors */}
          {corridorPaths.map((d, idx) => (
            <path
              key={`corr-${idx}`}
              d={d}
              fill="none"
              stroke="#94a3b8"
              strokeOpacity={0.45}
              strokeWidth={1.4 * invScale}
              strokeDasharray={`${5 * invScale} ${3 * invScale}`}
            />
          ))}

          {/* Sabah District Reference Nodes */}
          {Object.entries(SABAH_DISTRICT_COORDINATES).map(([district, coord]) => {
            const isMajor = MAJOR_HUB_DISTRICTS.has(district);
            if (!showAllDistricts && !isMajor && zoom < 1.8) return null;
            const { x, y } = latLngToSabahXY(coord.lat, coord.lng);
            return (
              <g key={`dist-${district}`} className="pointer-events-none">
                <circle
                  cx={x}
                  cy={y}
                  r={(isMajor ? 2.8 : 2.1) * invScale}
                  fill="#94a3b8"
                  stroke="#ffffff"
                  strokeWidth={0.9 * invScale}
                />
                <text
                  x={x + 4.5 * invScale}
                  y={y + 3 * invScale}
                  fontSize={(isMajor ? 9.5 : 8.5) * invScale}
                  fontWeight={isMajor ? 700 : 500}
                  fill="#475569"
                  opacity={0.85}
                >
                  {district}
                </text>
              </g>
            );
          })}

          {/* FLEET & SINGLE MODE: Render all project routes (KML multi-point polylines or Start->End) */}
          {mode !== 'picker' && mode !== 'route' &&
            projects.map((proj) => {
              const { start, end, hasDistinctEnd } = getProjectStartEnd(proj);
              const sXY = latLngToSabahXY(start.lat, start.lng);
              const eXY = latLngToSabahXY(end.lat, end.lng);
              const isSelected = proj.id === selectedProjectId;
              const isHovered = proj.id === hoveredProjectId;
              const colors = getStatusColor(proj.status);

              const projKmlRoutes: KmlRouteSegment[] =
                proj.kmlRoutes && proj.kmlRoutes.length > 0
                  ? proj.kmlRoutes
                  : proj.kmlRoutePoints && proj.kmlRoutePoints.length >= 2
                  ? [{ name: proj.kmlFileName || proj.code, points: proj.kmlRoutePoints }]
                  : [];
              const projKmlPlacemarks = proj.kmlPlacemarks || [];
              const hasProjKml = projKmlRoutes.length > 0;

              let midX = (sXY.x + eXY.x) / 2;
              let midY = (sXY.y + eXY.y) / 2;
              if (hasProjKml && projKmlRoutes[0].points.length > 0) {
                const firstSeg = projKmlRoutes[0].points;
                const midPt = firstSeg[Math.floor(firstSeg.length / 2)];
                const mXY = latLngToSabahXY(midPt.lat, midPt.lng);
                midX = mXY.x;
                midY = mXY.y;
              }
              const distKm =
                typeof proj.kmlTotalDistanceKm === 'number' && proj.kmlTotalDistanceKm > 0
                  ? proj.kmlTotalDistanceKm
                  : calculateDistanceKm(start, end);

              return (
                <g
                  key={proj.id}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredProjectId(proj.id)}
                  onMouseLeave={() => setHoveredProjectId((curr) => (curr === proj.id ? null : curr))}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    if (onSelectProject) onSelectProject(proj);
                  }}
                >
                  {/* Route Path: Full KML Polylines when present, else Start -> End line */}
                  {hasProjKml ? (
                    <>
                      {projKmlRoutes.map((seg, segIdx) => {
                        if (!seg.points || seg.points.length < 2) return null;
                        const pathD = geoPointsToSvgPath(seg.points);
                        return (
                          <g key={`${proj.id}-kml-${segIdx}`}>
                            <path
                              d={pathD}
                              fill="none"
                              stroke="transparent"
                              strokeWidth={12 * invScale}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            <path
                              d={pathD}
                              fill="none"
                              stroke="#ffffff"
                              strokeWidth={(isSelected || isHovered ? 5.2 : 3.6) * invScale}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              opacity={0.9}
                            />
                            <path
                              d={pathD}
                              fill="none"
                              stroke={colors.stroke}
                              strokeWidth={(isSelected || isHovered ? 3.2 : 2.2) * invScale}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              opacity={isSelected || isHovered ? 1 : 0.9}
                            />
                          </g>
                        );
                      })}
                      {(isSelected || isHovered || mode === 'single' || zoom >= 2.2) &&
                        projKmlPlacemarks.map((pm, pmIdx) => {
                          const pXY = latLngToSabahXY(pm.lat, pm.lng);
                          return (
                            <circle
                              key={`${proj.id}-pm-${pmIdx}`}
                              cx={pXY.x}
                              cy={pXY.y}
                              r={3.4 * invScale}
                              fill="#0284c7"
                              stroke="#ffffff"
                              strokeWidth={1.1 * invScale}
                            />
                          );
                        })}
                    </>
                  ) : (
                    hasDistinctEnd && (
                      <>
                        {/* Hit area for easier clicking */}
                        <line
                          x1={sXY.x}
                          y1={sXY.y}
                          x2={eXY.x}
                          y2={eXY.y}
                          stroke="transparent"
                          strokeWidth={12 * invScale}
                        />
                        <line
                          x1={sXY.x}
                          y1={sXY.y}
                          x2={eXY.x}
                          y2={eXY.y}
                          stroke={colors.stroke}
                          strokeWidth={(isSelected || isHovered ? 3.2 : 2.1) * invScale}
                          strokeDasharray={proj.status === 'Completed' ? undefined : `${5 * invScale} ${3 * invScale}`}
                          opacity={isSelected || isHovered ? 1 : 0.85}
                        />
                      </>
                    )
                  )}

                  {/* Selected Halo */}
                  {(isSelected || isHovered) && (
                    <circle
                      cx={sXY.x}
                      cy={sXY.y}
                      r={13 * invScale}
                      fill={colors.fill}
                      fillOpacity={0.18}
                      stroke={colors.stroke}
                      strokeWidth={1.2 * invScale}
                    />
                  )}

                  {/* Start Point Pin (Green / Status Ring) */}
                  <circle
                    cx={sXY.x}
                    cy={sXY.y}
                    r={(isSelected || isHovered ? 7.5 : 5.8) * invScale}
                    fill="#059669"
                    stroke="#ffffff"
                    strokeWidth={1.8 * invScale}
                  />
                  <text
                    x={sXY.x}
                    y={sXY.y + 2.8 * invScale}
                    textAnchor="middle"
                    fontSize={7.2 * invScale}
                    fontWeight={900}
                    fill="#ffffff"
                  >
                    S
                  </text>

                  {/* End Point Pin (Rose / Amber) */}
                  {(hasDistinctEnd || hasProjKml) && (
                    <>
                      <circle
                        cx={eXY.x}
                        cy={eXY.y}
                        r={(isSelected || isHovered ? 7.2 : 5.4) * invScale}
                        fill="#e11d48"
                        stroke="#ffffff"
                        strokeWidth={1.6 * invScale}
                      />
                      <text
                        x={eXY.x}
                        y={eXY.y + 2.6 * invScale}
                        textAnchor="middle"
                        fontSize={6.8 * invScale}
                        fontWeight={900}
                        fill="#ffffff"
                      >
                        E
                      </text>
                    </>
                  )}

                  {/* Project Code Tag when selected, hovered, single mode, or zoomed in */}
                  {(isSelected || isHovered || mode === 'single' || zoom >= 2.2) && (
                    <g transform={`translate(${midX}, ${midY - 12 * invScale})`}>
                      <rect
                        x={-42 * invScale}
                        y={-10 * invScale}
                        width={84 * invScale}
                        height={15 * invScale}
                        rx={4 * invScale}
                        fill="#0f172a"
                        fillOpacity={0.9}
                      />
                      <text
                        x={0}
                        y={0}
                        textAnchor="middle"
                        fontSize={7.8 * invScale}
                        fontWeight={700}
                        fill="#ffffff"
                        fontFamily="monospace"
                      >
                        {proj.code} {(hasDistinctEnd || hasProjKml) ? `(${formatDistanceSpan(distKm)})` : ''}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

          {/* PICKER & ROUTE MODE: Live KML Route Preview (or Start/End fallback) */}
          {(mode === 'picker' || mode === 'route') && (hasKmlGeometry || startPoint) && (() => {
            if (hasKmlGeometry) {
              const firstRoute = kmlRoutes[0];
              const lastRoute = kmlRoutes[kmlRoutes.length - 1];
              const kmlStart =
                startPoint ||
                firstRoute?.points[0] ||
                (kmlPlacemarks[0] ? { lat: kmlPlacemarks[0].lat, lng: kmlPlacemarks[0].lng } : null);
              const kmlEnd =
                endPoint ||
                (lastRoute ? lastRoute.points[lastRoute.points.length - 1] : null) ||
                (kmlPlacemarks.length > 1
                  ? {
                      lat: kmlPlacemarks[kmlPlacemarks.length - 1].lat,
                      lng: kmlPlacemarks[kmlPlacemarks.length - 1].lng
                    }
                  : null);

              const sXY = kmlStart ? latLngToSabahXY(kmlStart.lat, kmlStart.lng) : null;
              const eXY = kmlEnd ? latLngToSabahXY(kmlEnd.lat, kmlEnd.lng) : null;
              const hasDistinctEndpoints =
                sXY && eXY && (Math.abs(sXY.x - eXY.x) > 0.5 || Math.abs(sXY.y - eXY.y) > 0.5);

              // Label anchor at midpoint of primary KML segment
              let labelX = sXY ? sXY.x : SABAH_MAP_BOUNDS.width / 2;
              let labelY = sXY ? sXY.y : SABAH_MAP_BOUNDS.height / 2;
              if (firstRoute && firstRoute.points.length >= 2) {
                const midPt = firstRoute.points[Math.floor(firstRoute.points.length / 2)];
                const mXY = latLngToSabahXY(midPt.lat, midPt.lng);
                labelX = mXY.x;
                labelY = mXY.y;
              }

              const displayDistanceKm =
                typeof kmlTotalDistanceKm === 'number' && kmlTotalDistanceKm > 0
                  ? kmlTotalDistanceKm
                  : pickerDistanceKm;

              return (
                <g>
                  {/* KML Route Polylines */}
                  {kmlRoutes.map((seg, idx) => {
                    if (!seg.points || seg.points.length < 2) return null;
                    const pathD = geoPointsToSvgPath(seg.points);
                    return (
                      <g key={`kml-route-${idx}`}>
                        {/* Outer glow/casing */}
                        <path
                          d={pathD}
                          fill="none"
                          stroke="#ffffff"
                          strokeWidth={5.6 * invScale}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity={0.95}
                        />
                        {/* Primary KML Fiber Path */}
                        <path
                          d={pathD}
                          fill="none"
                          stroke={idx % 2 === 0 ? '#2563eb' : '#0284c7'}
                          strokeWidth={3.2 * invScale}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        {/* Show KML route vertices when extra-zoomed in for close inspection */}
                        {zoom >= 15 && seg.points.length <= 400 &&
                          seg.points.map((pt, vIdx) => {
                            if (vIdx === 0 || vIdx === seg.points.length - 1) return null;
                            const vXY = latLngToSabahXY(pt.lat, pt.lng);
                            if (
                              vXY.x < viewBox.minX - 10 * invScale ||
                              vXY.x > viewBox.minX + viewBox.vw + 10 * invScale ||
                              vXY.y < viewBox.minY - 10 * invScale ||
                              vXY.y > viewBox.minY + viewBox.vh + 10 * invScale
                            ) {
                              return null;
                            }
                            return (
                              <circle
                                key={`kml-v-${idx}-${vIdx}`}
                                cx={vXY.x}
                                cy={vXY.y}
                                r={2.4 * invScale}
                                fill="#ffffff"
                                stroke={idx % 2 === 0 ? '#1d4ed8' : '#0369a1'}
                                strokeWidth={1.2 * invScale}
                              />
                            );
                          })}
                      </g>
                    );
                  })}

                  {/* KML Placemark Waypoints */}
                  {kmlPlacemarks.map((pm, idx) => {
                    const pXY = latLngToSabahXY(pm.lat, pm.lng);
                    const showPmLabel = kmlPlacemarks.length <= 8 || zoom >= 3.2;
                    return (
                      <g key={`kml-pm-${idx}`}>
                        <circle
                          cx={pXY.x}
                          cy={pXY.y}
                          r={4.2 * invScale}
                          fill="#0284c7"
                          stroke="#ffffff"
                          strokeWidth={1.5 * invScale}
                        />
                        {showPmLabel && pm.name && (
                          <text
                            x={pXY.x + 6 * invScale}
                            y={pXY.y + 3 * invScale}
                            fontSize={7.8 * invScale}
                            fontWeight={700}
                            fill="#0c4a6e"
                            stroke="#ffffff"
                            strokeWidth={2 * invScale}
                            paintOrder="stroke"
                          >
                            {pm.name.length > 26 ? `${pm.name.slice(0, 26)}…` : pm.name}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* KML Total Route Distance Badge */}
                  {displayDistanceKm !== null && displayDistanceKm > 0 && (
                    <g transform={`translate(${labelX}, ${labelY - 14 * invScale})`}>
                      <rect
                        x={-42 * invScale}
                        y={-9.5 * invScale}
                        width={84 * invScale}
                        height={15 * invScale}
                        rx={4 * invScale}
                        fill="#1e3a8a"
                        fillOpacity={0.94}
                      />
                      <text
                        x={0}
                        y={1 * invScale}
                        textAnchor="middle"
                        fontSize={8.2 * invScale}
                        fontWeight={700}
                        fill="#ffffff"
                      >
                        KML · {formatDistanceSpan(displayDistanceKm)}
                      </text>
                    </g>
                  )}

                  {/* KML Route Start Marker */}
                  {sXY && (
                    <>
                      <circle
                        cx={sXY.x}
                        cy={sXY.y}
                        r={13 * invScale}
                        fill="#10b981"
                        fillOpacity={0.22}
                      />
                      <circle
                        cx={sXY.x}
                        cy={sXY.y}
                        r={7.8 * invScale}
                        fill="#059669"
                        stroke="#ffffff"
                        strokeWidth={2 * invScale}
                      />
                      <text
                        x={sXY.x}
                        y={sXY.y + 2.8 * invScale}
                        textAnchor="middle"
                        fontSize={7.6 * invScale}
                        fontWeight={900}
                        fill="#ffffff"
                      >
                        S
                      </text>
                    </>
                  )}

                  {/* KML Route End Marker */}
                  {eXY && hasDistinctEndpoints && (
                    <>
                      <circle
                        cx={eXY.x}
                        cy={eXY.y}
                        r={13 * invScale}
                        fill="#f43f5e"
                        fillOpacity={0.22}
                      />
                      <circle
                        cx={eXY.x}
                        cy={eXY.y}
                        r={7.8 * invScale}
                        fill="#e11d48"
                        stroke="#ffffff"
                        strokeWidth={2 * invScale}
                      />
                      <text
                        x={eXY.x}
                        y={eXY.y + 2.8 * invScale}
                        textAnchor="middle"
                        fontSize={7.6 * invScale}
                        fontWeight={900}
                        fill="#ffffff"
                      >
                        E
                      </text>
                    </>
                  )}
                </g>
              );
            }

            if (!startPoint) return null;
            const sXY = latLngToSabahXY(startPoint.lat, startPoint.lng);
            const eXY = endPoint ? latLngToSabahXY(endPoint.lat, endPoint.lng) : null;
            const hasDistinct = eXY && (Math.abs(sXY.x - eXY.x) > 0.5 || Math.abs(sXY.y - eXY.y) > 0.5);
            const midX = eXY ? (sXY.x + eXY.x) / 2 : sXY.x;
            const midY = eXY ? (sXY.y + eXY.y) / 2 : sXY.y;

            return (
              <g>
                {eXY && hasDistinct && (
                  <>
                    <line
                      x1={sXY.x}
                      y1={sXY.y}
                      x2={eXY.x}
                      y2={eXY.y}
                      stroke="#2563eb"
                      strokeWidth={3.2 * invScale}
                      strokeDasharray={`${6 * invScale} ${4 * invScale}`}
                    />
                    {pickerDistanceKm !== null && (
                      <g transform={`translate(${midX}, ${midY - 10 * invScale})`}>
                        <rect
                          x={-34 * invScale}
                          y={-9 * invScale}
                          width={68 * invScale}
                          height={15 * invScale}
                          rx={4 * invScale}
                          fill="#1e3a8a"
                          fillOpacity={0.92}
                        />
                        <text
                          x={0}
                          y={1 * invScale}
                          textAnchor="middle"
                          fontSize={8.5 * invScale}
                          fontWeight={700}
                          fill="#ffffff"
                        >
                          {formatDistanceSpan(pickerDistanceKm)}
                        </text>
                      </g>
                    )}
                  </>
                )}

                {/* District / Start Pin */}
                <circle
                  cx={sXY.x}
                  cy={sXY.y}
                  r={14 * invScale}
                  fill="#10b981"
                  fillOpacity={0.22}
                />
                <circle
                  cx={sXY.x}
                  cy={sXY.y}
                  r={8.5 * invScale}
                  fill="#059669"
                  stroke="#ffffff"
                  strokeWidth={2 * invScale}
                />
                <text
                  x={sXY.x}
                  y={sXY.y + 3 * invScale}
                  textAnchor="middle"
                  fontSize={8 * invScale}
                  fontWeight={900}
                  fill="#ffffff"
                >
                  {mode === 'route' && !eXY ? '●' : 'S'}
                </text>
                <text
                  x={sXY.x}
                  y={sXY.y + 18 * invScale}
                  textAnchor="middle"
                  fontSize={8.5 * invScale}
                  fontWeight={800}
                  fill="#065f46"
                >
                  {mode === 'route' && !eXY ? 'DISTRICT' : 'START'}
                </text>

                {/* End Pin */}
                {eXY && (
                  <>
                    <circle
                      cx={eXY.x}
                      cy={eXY.y}
                      r={14 * invScale}
                      fill="#f43f5e"
                      fillOpacity={0.22}
                    />
                    <circle
                      cx={eXY.x}
                      cy={eXY.y}
                      r={8.5 * invScale}
                      fill="#e11d48"
                      stroke="#ffffff"
                      strokeWidth={2 * invScale}
                    />
                    <text
                      x={eXY.x}
                      y={eXY.y + 3 * invScale}
                      textAnchor="middle"
                      fontSize={8 * invScale}
                      fontWeight={900}
                      fill="#ffffff"
                    >
                      E
                    </text>
                    <text
                      x={eXY.x}
                      y={eXY.y + 18 * invScale}
                      textAnchor="middle"
                      fontSize={8.5 * invScale}
                      fontWeight={800}
                      fill="#9f1239"
                    >
                      END
                    </text>
                  </>
                )}
              </g>
            );
          })()}
        </svg>

        {/* Bottom-Left Legend & Cursor Coordinates */}
        <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-2 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px] shadow-xs">
          <span className="flex items-center gap-1 font-semibold text-emerald-700">
            <span className="w-3.5 h-3.5 rounded-full bg-emerald-600 text-white text-[9px] font-black inline-flex items-center justify-center">
              S
            </span>
            <span>Route Start</span>
          </span>
          <span className="text-slate-300">|</span>
          <span className="flex items-center gap-1 font-semibold text-rose-700">
            <span className="w-3.5 h-3.5 rounded-full bg-rose-600 text-white text-[9px] font-black inline-flex items-center justify-center">
              E
            </span>
            <span>Route End</span>
          </span>
          <span className="text-slate-300 hidden sm:inline">|</span>
          <span className="hidden sm:flex items-center gap-1 text-blue-700 font-medium">
            <span className="w-4 border-t-2 border-blue-600 inline-block" />
            <span>KML Fiber Route</span>
          </span>
          {cursorLatLng && (
            <>
              <span className="text-slate-300 hidden md:inline">|</span>
              <span className="hidden md:inline font-mono text-[10px] text-slate-600 tabular-nums">
                {cursorLatLng.lat.toFixed(zoom >= 15 ? 5 : 4)}°N, {cursorLatLng.lng.toFixed(zoom >= 15 ? 5 : 4)}°E
              </span>
            </>
          )}
          <span className="text-slate-300 hidden lg:inline">|</span>
          <span className="hidden lg:inline text-[10px] text-slate-500">
            Scroll to zoom · Drag to pan
          </span>
        </div>

        {/* Bottom-Right Live Metric Scale Bar */}
        <div className="absolute bottom-3 right-3 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg px-2.5 py-1.5 shadow-xs flex items-center gap-2 pointer-events-none">
          <div className="flex flex-col items-end gap-0.5">
            <span className="text-[10px] font-mono font-bold text-slate-700 leading-none tabular-nums">
              {scaleBar.label}
            </span>
            <div
              className="h-1.5 border-x-2 border-b-2 border-slate-700"
              style={{ width: `${Math.round(scaleBar.widthPct * 3.8)}px`, minWidth: '34px', maxWidth: '110px' }}
            />
          </div>
          <span className="text-[10px] font-mono font-semibold text-teal-700 border-l border-slate-200 pl-2 tabular-nums">
            {formatZoomLabel(zoom)}
          </span>
        </div>

        {/* Route Mode KML Status Overlay */}
        {mode === 'route' && (
          <div className="absolute top-3 left-3 max-w-[calc(100%-1.5rem)] bg-slate-900/85 text-white text-[11px] px-2.5 py-1.5 rounded-lg backdrop-blur-xs shadow-xs flex items-center gap-2">
            <FileCode2 className={`w-3.5 h-3.5 shrink-0 ${hasKmlGeometry ? 'text-emerald-400' : 'text-sky-300'}`} />
            {hasKmlGeometry ? (
              <span className="truncate">
                <strong>KML Synced:</strong> {kmlFileName || 'Uploaded Route'}
                {kmlRoutes.length > 0 ? ` · ${kmlRoutes.length} route${kmlRoutes.length > 1 ? 's' : ''}` : ''}
                {kmlPlacemarks.length > 0 ? ` · ${kmlPlacemarks.length} waypoint${kmlPlacemarks.length > 1 ? 's' : ''}` : ''}
                {typeof kmlTotalDistanceKm === 'number' && kmlTotalDistanceKm > 0
                  ? ` · ${formatDistanceSpan(kmlTotalDistanceKm)}`
                  : ''}
              </span>
            ) : (
              <span>Upload a .kml file above to sync and preview the fiber route on the Sabah map</span>
            )}
          </div>
        )}

        {/* Picker Helper Pill */}
        {mode === 'picker' && (
          <div className="absolute top-3 left-3 bg-slate-900/85 text-white text-[11px] px-2.5 py-1.5 rounded-lg backdrop-blur-xs shadow-xs flex items-center gap-2">
            <Navigation className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>
              {activePickTarget === 'start'
                ? 'Click anywhere on Sabah map to set Start Point (Lat/Long)'
                : activePickTarget === 'end'
                ? 'Click anywhere on Sabah map to set End Point (Lat/Long)'
                : 'Drag to pan or use zoom buttons to inspect route'}
            </span>
          </div>
        )}

        {/* Active / Hovered Project Floating Card (Fleet Mode) */}
        {mode === 'fleet' && activeProject && (() => {
          const { start, end, hasDistinctEnd } = getProjectStartEnd(activeProject);
          const distKm =
            typeof activeProject.kmlTotalDistanceKm === 'number' && activeProject.kmlTotalDistanceKm > 0
              ? activeProject.kmlTotalDistanceKm
              : calculateDistanceKm(start, end);
          const statusStyle = getStatusColor(activeProject.status);
          return (
            <div className="absolute top-3 right-3 w-72 max-w-[calc(100%-1.5rem)] bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl shadow-lg p-3.5 text-xs space-y-2 z-10">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white font-mono font-bold text-[10px]">
                      {activeProject.code}
                    </span>
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${statusStyle.badge}`}>
                      {activeProject.status}
                    </span>
                  </div>
                  <h4 className="font-bold text-slate-900 mt-1 line-clamp-1">{activeProject.name}</h4>
                  <p className="text-[11px] text-slate-500">
                    {activeProject.region}, Sabah • {activeProject.contractor}
                  </p>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 space-y-1 font-mono text-[10px]">
                {activeProject.kmlFileName && (
                  <div className="flex items-center justify-between pb-1 border-b border-slate-200 font-sans">
                    <span className="text-indigo-700 font-bold flex items-center gap-1">
                      <FileCode2 className="w-3 h-3 shrink-0" />
                      <span>KML File:</span>
                    </span>
                    <span className="text-slate-800 font-semibold truncate max-w-[140px]" title={activeProject.kmlFileName}>
                      {activeProject.kmlFileName}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-emerald-700 font-bold flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-600 inline-block" />
                    START:
                  </span>
                  <span className="text-slate-800">{start.lat.toFixed(4)}°N, {start.lng.toFixed(4)}°E</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-rose-700 font-bold flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-rose-600 inline-block" />
                    END:
                  </span>
                  <span className="text-slate-800">{end.lat.toFixed(4)}°N, {end.lng.toFixed(4)}°E</span>
                </div>
                {(hasDistinctEnd || activeProject.kmlFileName) && (
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200 text-blue-700 font-sans font-semibold">
                    <span>{activeProject.kmlFileName ? 'KML Route Length:' : 'Span Distance:'}</span>
                    <span>{formatDistanceSpan(distKm)}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                {onOpenProjectDetails && (
                  <button
                    type="button"
                    onClick={() => onOpenProjectDetails(activeProject)}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700 transition-colors flex items-center justify-center gap-1"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Inspect Site</span>
                  </button>
                )}
                <a
                  href={getGoogleMapsRouteUrl(start, end)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-1.5 px-2.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 font-semibold border border-slate-200 flex items-center gap-1"
                  title="Open route in Google Maps"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>GMap</span>
                </a>
              </div>
            </div>
          );
        })()}
      </div>
      )}
    </div>
  );

  if (isExpanded && typeof document !== 'undefined') {
    return createPortal(
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title || 'Expanded Sabah Route Map'}
        className="fixed inset-0 z-[100] bg-slate-950/82 backdrop-blur-md p-3 sm:p-5 flex items-center justify-center"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setIsExpanded(false);
          }
        }}
      >
        <div className="w-full h-full max-w-[1680px] max-h-[94vh] flex flex-col">
          {mapContent}
        </div>
      </div>,
      document.body
    );
  }

  return mapContent;
};
