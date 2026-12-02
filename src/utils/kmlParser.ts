import { calculateDistanceKm, GeoPoint } from './geo';
import { KmlPlacemark, KmlRouteSegment } from '../types';

export interface ParsedKmlResult {
  fileName: string;
  routes: KmlRouteSegment[];
  placemarks: KmlPlacemark[];
  flattenedPoints: GeoPoint[];
  startPoint: GeoPoint;
  endPoint: GeoPoint;
  centerPoint: GeoPoint;
  totalDistanceKm: number;
  rawVertexCount: number;
}

const MAX_ROUTES = 25;
const MAX_POINTS_PER_ROUTE = 120;
const MAX_FLATTENED_POINTS = 250;
const MAX_PLACEMARKS = 50;

function roundCoord(value: number): number {
  return Number(value.toFixed(6));
}

function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Downsamples a polyline uniformly while strictly preserving the first and last vertices.
 */
function downsamplePoints(points: GeoPoint[], maxPoints: number): GeoPoint[] {
  if (points.length <= maxPoints) return points;
  if (maxPoints < 2) return points.slice(0, maxPoints);

  const sampled: GeoPoint[] = [points[0]];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 1; i < maxPoints - 1; i++) {
    const idx = Math.round(i * step);
    sampled.push(points[idx]);
  }
  sampled.push(points[points.length - 1]);
  return sampled;
}

/**
 * Parses KML `<coordinates>` text: whitespace-separated tuples of `lng,lat[,alt]`.
 */
function parseCoordinatesText(raw: string): GeoPoint[] {
  const tokens = raw
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const pts: GeoPoint[] = [];
  for (const token of tokens) {
    const parts = token.split(',');
    if (parts.length < 2) continue;
    const lng = parseFloat(parts[0]);
    const lat = parseFloat(parts[1]);
    if (!isValidLatLng(lat, lng)) continue;
    pts.push({ lat: roundCoord(lat), lng: roundCoord(lng) });
  }
  return pts;
}

/**
 * Parses `<gx:Track>` `<gx:coord>` elements (`lng lat [alt]`).
 */
function parseGxTrackElement(trackEl: Element): GeoPoint[] {
  const coords = Array.from(trackEl.getElementsByTagName('*')).filter(
    (el) => el.localName.toLowerCase() === 'coord'
  );
  const pts: GeoPoint[] = [];
  for (const el of coords) {
    const parts = (el.textContent || '').trim().split(/\s+/);
    if (parts.length < 2) continue;
    const lng = parseFloat(parts[0]);
    const lat = parseFloat(parts[1]);
    if (!isValidLatLng(lat, lng)) continue;
    pts.push({ lat: roundCoord(lat), lng: roundCoord(lng) });
  }
  return pts;
}

function getDirectChildName(el: Element): string | undefined {
  for (let i = 0; i < el.children.length; i++) {
    const child = el.children[i];
    if (child.localName.toLowerCase() === 'name') {
      const text = (child.textContent || '').trim();
      if (text) return text.slice(0, 100);
    }
  }
  return undefined;
}

function getElementsByLocalName(root: Document | Element, localName: string): Element[] {
  const target = localName.toLowerCase();
  return Array.from(root.getElementsByTagName('*')).filter(
    (el) => el.localName.toLowerCase() === target
  );
}

function calculatePolylineDistanceKm(points: GeoPoint[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += calculateDistanceKm(points[i - 1], points[i]);
  }
  return total;
}

/**
 * Parses a KML XML string into normalized route polylines, placemarks, endpoints, and total route length.
 */
export function parseKmlText(xmlText: string, fileName: string): ParsedKmlResult {
  const trimmed = xmlText.trim();
  if (!trimmed) {
    throw new Error('The uploaded KML file is empty.');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(trimmed, 'application/xml');
  const parseError = doc.getElementsByTagName('parsererror');
  if (parseError.length > 0) {
    throw new Error('Invalid KML/XML format. Please upload a valid Google Earth / GIS .kml file.');
  }

  const rawRoutes: Array<{ name?: string; points: GeoPoint[] }> = [];
  const rawPlacemarks: KmlPlacemark[] = [];
  let rawVertexCount = 0;

  const extractFromContainer = (container: Document | Element, fallbackName?: string) => {
    // LineStrings
    const lineStrings = getElementsByLocalName(container, 'LineString');
    lineStrings.forEach((ls, idx) => {
      const coordEls = getElementsByLocalName(ls, 'coordinates');
      coordEls.forEach((ce) => {
        const pts = parseCoordinatesText(ce.textContent || '');
        if (pts.length >= 2) {
          rawVertexCount += pts.length;
          rawRoutes.push({
            name: fallbackName || `Route ${rawRoutes.length + idx + 1}`,
            points: pts
          });
        } else if (pts.length === 1) {
          rawVertexCount += 1;
          rawPlacemarks.push({
            name: fallbackName || `Waypoint ${rawPlacemarks.length + 1}`,
            lat: pts[0].lat,
            lng: pts[0].lng
          });
        }
      });
    });

    // LinearRings (e.g., Polygon boundaries)
    const linearRings = getElementsByLocalName(container, 'LinearRing');
    linearRings.forEach((lr) => {
      const coordEls = getElementsByLocalName(lr, 'coordinates');
      coordEls.forEach((ce) => {
        const pts = parseCoordinatesText(ce.textContent || '');
        if (pts.length >= 2) {
          rawVertexCount += pts.length;
          rawRoutes.push({
            name: fallbackName || `Boundary ${rawRoutes.length + 1}`,
            points: pts
          });
        }
      });
    });

    // gx:Track paths
    const tracks = getElementsByLocalName(container, 'Track');
    tracks.forEach((tr) => {
      const pts = parseGxTrackElement(tr);
      if (pts.length >= 2) {
        rawVertexCount += pts.length;
        rawRoutes.push({
          name: fallbackName || `Track ${rawRoutes.length + 1}`,
          points: pts
        });
      }
    });

    // Point placemarks
    const pointEls = getElementsByLocalName(container, 'Point');
    pointEls.forEach((ptEl) => {
      const coordEls = getElementsByLocalName(ptEl, 'coordinates');
      coordEls.forEach((ce) => {
        const pts = parseCoordinatesText(ce.textContent || '');
        if (pts.length >= 1) {
          rawVertexCount += 1;
          rawPlacemarks.push({
            name: fallbackName || `Point ${rawPlacemarks.length + 1}`,
            lat: pts[0].lat,
            lng: pts[0].lng
          });
        }
      });
    });
  };

  const placemarkEls = getElementsByLocalName(doc, 'Placemark');
  if (placemarkEls.length > 0) {
    placemarkEls.forEach((pm) => {
      const pmName = getDirectChildName(pm);
      extractFromContainer(pm, pmName);
    });
  } else {
    // Fallback if KML has bare geometries without <Placemark> wrapper
    extractFromContainer(doc);
  }

  if (rawRoutes.length === 0 && rawPlacemarks.length === 0) {
    throw new Error(
      'No valid coordinates were found in this KML file. Ensure it contains at least one <LineString>, <Polygon>, or <Point> with <coordinates>.'
    );
  }

  // Calculate true total route distance before downsampling
  let totalDistanceKm = 0;
  if (rawRoutes.length > 0) {
    totalDistanceKm = rawRoutes.reduce(
      (sum, route) => sum + calculatePolylineDistanceKm(route.points),
      0
    );
  } else if (rawPlacemarks.length >= 2) {
    // Connect point placemarks sequentially when no explicit LineString exists
    const pmPoints: GeoPoint[] = rawPlacemarks.map((p) => ({ lat: p.lat, lng: p.lng }));
    totalDistanceKm = calculatePolylineDistanceKm(pmPoints);
    rawRoutes.push({
      name: fileName.replace(/\.[^/.]+$/, '') || 'KML Waypoint Path',
      points: pmPoints
    });
  }

  // Cap & downsample routes and placemarks so Firestore storage and SVG rendering stay fast
  const routes: KmlRouteSegment[] = rawRoutes.slice(0, MAX_ROUTES).map((r, idx) => ({
    name: (r.name || `Segment ${idx + 1}`).slice(0, 100),
    points: downsamplePoints(r.points, MAX_POINTS_PER_ROUTE)
  }));

  const placemarks: KmlPlacemark[] = rawPlacemarks.slice(0, MAX_PLACEMARKS).map((p, idx) => ({
    name: (p.name || `Waypoint ${idx + 1}`).slice(0, 100),
    lat: roundCoord(p.lat),
    lng: roundCoord(p.lng)
  }));

  const allPointsCombined: GeoPoint[] = [
    ...routes.flatMap((r) => r.points),
    ...placemarks.map((p) => ({ lat: p.lat, lng: p.lng }))
  ];

  const flattenedPoints = downsamplePoints(
    routes.length > 0 ? routes.flatMap((r) => r.points) : allPointsCombined,
    MAX_FLATTENED_POINTS
  );

  const firstRoute = routes[0];
  const lastRoute = routes[routes.length - 1];

  const startPoint: GeoPoint = firstRoute
    ? firstRoute.points[0]
    : { lat: placemarks[0].lat, lng: placemarks[0].lng };

  const endPoint: GeoPoint = lastRoute
    ? lastRoute.points[lastRoute.points.length - 1]
    : {
        lat: placemarks[placemarks.length - 1].lat,
        lng: placemarks[placemarks.length - 1].lng
      };

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const pt of allPointsCombined) {
    if (pt.lat < minLat) minLat = pt.lat;
    if (pt.lat > maxLat) maxLat = pt.lat;
    if (pt.lng < minLng) minLng = pt.lng;
    if (pt.lng > maxLng) maxLng = pt.lng;
  }

  const centerPoint: GeoPoint = {
    lat: roundCoord((minLat + maxLat) / 2),
    lng: roundCoord((minLng + maxLng) / 2)
  };

  return {
    fileName: fileName.slice(0, 200),
    routes,
    placemarks,
    flattenedPoints,
    startPoint,
    endPoint,
    centerPoint,
    totalDistanceKm: Number(totalDistanceKm.toFixed(3)),
    rawVertexCount
  };
}

/**
 * Reads a browser File object as UTF-8 text and parses it as KML.
 */
export async function parseKmlFile(file: File): Promise<ParsedKmlResult> {
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('KML file is too large (max 10 MB).');
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.kmz')) {
    throw new Error(
      'KMZ (zipped) files are not supported directly. Please export or save as an uncompressed .kml file from Google Earth.'
    );
  }
  const text = await file.text();
  return parseKmlText(text, file.name);
}

/**
 * Generates a realistic multi-point Sabah fiber route .kml document around the selected district
 * for quick testing or template export.
 */
export function generateSampleSabahKml(
  districtName: string,
  baseCoord: GeoPoint,
  projectCode = 'SABAH-ROUTE'
): string {
  const waypoints: Array<{ name: string; lat: number; lng: number }> = [
    { name: `${projectCode} - Start Node (${districtName} Hub)`, lat: baseCoord.lat, lng: baseCoord.lng },
    { name: `${projectCode} - Pole Cluster P1`, lat: baseCoord.lat + 0.0065, lng: baseCoord.lng + 0.0082 },
    { name: `${projectCode} - Splice Joint SJ-01`, lat: baseCoord.lat + 0.0148, lng: baseCoord.lng + 0.0135 },
    { name: `${projectCode} - Pole Cluster P2`, lat: baseCoord.lat + 0.0212, lng: baseCoord.lng + 0.0228 },
    { name: `${projectCode} - End Node (Termination Site)`, lat: baseCoord.lat + 0.0275, lng: baseCoord.lng + 0.0315 }
  ];

  const lineCoords = waypoints
    .map((w) => `          ${w.lng.toFixed(6)},${w.lat.toFixed(6)},0`)
    .join('\n');

  const pointPlacemarks = waypoints
    .map(
      (w) => `    <Placemark>
      <name>${w.name}</name>
      <Point>
        <coordinates>${w.lng.toFixed(6)},${w.lat.toFixed(6)},0</coordinates>
      </Point>
    </Placemark>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${projectCode} - ${districtName}, Sabah Fiber Route</name>
    <Placemark>
      <name>${projectCode} Main Fiber Corridor</name>
      <LineString>
        <tessellate>1</tessellate>
        <coordinates>
${lineCoords}
        </coordinates>
      </LineString>
    </Placemark>
${pointPlacemarks}
  </Document>
</kml>
`;
}
