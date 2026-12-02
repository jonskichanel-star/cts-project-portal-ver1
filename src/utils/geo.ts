export interface GeoPoint {
  lat: number;
  lng: number;
}

/**
 * Sabah bounding box for clean 1:1 equirectangular SVG projection (880 x 700 viewBox -> 200 px/degree)
 */
export const SABAH_MAP_BOUNDS = {
  minLat: 3.95,
  maxLat: 7.45,
  minLng: 115.05,
  maxLng: 119.45,
  width: 880,
  height: 700
};

export function latLngToSabahXY(lat: number, lng: number): { x: number; y: number } {
  const { minLat, maxLat, minLng, maxLng, width, height } = SABAH_MAP_BOUNDS;
  const x = ((lng - minLng) / (maxLng - minLng)) * width;
  const y = ((maxLat - lat) / (maxLat - minLat)) * height;
  return { x, y };
}

export function sabahXYToLatLng(x: number, y: number): GeoPoint {
  const { minLat, maxLat, minLng, maxLng, width, height } = SABAH_MAP_BOUNDS;
  const lng = minLng + (x / width) * (maxLng - minLng);
  const lat = maxLat - (y / height) * (maxLat - minLat);
  return {
    lat: Number(lat.toFixed(5)),
    lng: Number(lng.toFixed(5))
  };
}

/**
 * Calculate Haversine distance in kilometers between two GPS coordinates
 */
export function calculateDistanceKm(start: GeoPoint, end: GeoPoint): number {
  const R = 6371; // Earth radius in km
  const dLat = ((end.lat - start.lat) * Math.PI) / 180;
  const dLng = ((end.lng - start.lng) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((start.lat * Math.PI) / 180) *
      Math.cos((end.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistanceSpan(km: number): string {
  if (!isFinite(km) || km < 0) return '0 m';
  if (km < 1) {
    return `${Math.round(km * 1000)} m`;
  }
  return `${km.toFixed(2)} km`;
}

export function getGoogleMapsRouteUrl(start: GeoPoint, end?: GeoPoint): string {
  if (end && (start.lat !== end.lat || start.lng !== end.lng)) {
    return `https://www.google.com/maps/dir/?api=1&origin=${start.lat},${start.lng}&destination=${end.lat},${end.lng}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${start.lat},${start.lng}`;
}

// Accurate WGS84 coastline vertices for Sabah mainland & major islands
export const SABAH_MAINLAND_COORDS: [number, number][] = [
  [5.02, 115.54],
  [5.22, 115.58],
  [5.32, 115.42],
  [5.46, 115.45],
  [5.57, 115.57],
  [5.50, 115.72],
  [5.54, 115.80],
  [5.73, 115.92],
  [5.89, 116.02],
  [5.98, 116.06],
  [6.08, 116.12],
  [6.19, 116.21],
  [6.39, 116.35],
  [6.52, 116.49],
  [6.72, 116.65],
  [6.90, 116.71],
  [7.03, 116.74],
  [6.95, 116.86],
  [6.84, 116.85],
  [6.67, 116.79],
  [6.55, 116.77],
  [6.66, 116.92],
  [6.82, 117.01],
  [6.91, 117.11],
  [6.84, 117.24],
  [6.59, 117.28],
  [6.56, 117.16],
  [6.48, 117.36],
  [6.36, 117.50],
  [6.16, 117.68],
  [5.96, 117.62],
  [5.98, 117.95],
  [5.89, 118.13],
  [5.76, 118.08],
  [5.83, 118.29],
  [5.66, 118.54],
  [5.52, 118.78],
  [5.43, 119.16],
  [5.24, 119.27],
  [5.06, 119.01],
  [5.03, 118.56],
  [5.03, 118.33],
  [4.88, 118.20],
  [4.71, 118.27],
  [4.60, 118.42],
  [4.50, 118.62],
  [4.42, 118.58],
  [4.40, 118.28],
  [4.26, 118.05],
  [4.24, 117.88],
  [4.27, 117.72],
  [4.20, 117.64],
  [4.16, 117.48],
  [4.22, 117.30],
  [4.32, 117.10],
  [4.38, 116.65],
  [4.31, 116.30],
  [4.48, 115.85],
  [4.42, 115.72],
  [4.72, 115.68],
  [5.02, 115.54]
];

export const SABAH_ISLANDS_COORDS: [number, number][][] = [
  // Banggi Island
  [
    [7.24, 117.08],
    [7.33, 117.18],
    [7.26, 117.31],
    [7.12, 117.25],
    [7.11, 117.11]
  ],
  // Balambangan Island
  [
    [7.25, 116.86],
    [7.30, 116.95],
    [7.21, 116.96],
    [7.16, 116.88]
  ],
  // Jambongan Island
  [
    [6.72, 117.41],
    [6.76, 117.50],
    [6.64, 117.52],
    [6.64, 117.42]
  ],
  // Labuan Island
  [
    [5.37, 115.22],
    [5.35, 115.28],
    [5.26, 115.26],
    [5.28, 115.19]
  ],
  // Bum Bum Island (Semporna)
  [
    [4.50, 118.66],
    [4.48, 118.74],
    [4.43, 118.71],
    [4.45, 118.65]
  ],
  // Sebatik Island (Northern Sabah portion)
  [
    [4.22, 117.73],
    [4.20, 117.91],
    [4.16, 117.92],
    [4.16, 117.74]
  ]
];

// Major Sabah fiber/highway trunk corridors for visual geographical context
export const SABAH_CORRIDORS: [number, number][][] = [
  // West Coast Pan-Borneo (Sipitang -> Beaufort -> Papar -> KK -> Tuaran -> Kota Belud -> Kudat)
  [
    [5.0833, 115.5500],
    [5.3472, 115.7444],
    [5.7333, 115.9333],
    [5.9133, 116.1158],
    [5.9804, 116.0735],
    [6.1806, 116.2306],
    [6.3500, 116.4333],
    [6.4967, 116.7672],
    [6.8837, 116.8475]
  ],
  // East-West Highway (KK -> Ranau -> Telupid -> Sandakan)
  [
    [5.9804, 116.0735],
    [5.9536, 116.6644],
    [5.6272, 117.1264],
    [5.8833, 117.5500],
    [5.8388, 118.1173]
  ],
  // East Coast Trunk (Sandakan -> Kinabatangan -> Lahad Datu -> Kunak -> Tawau / Semporna)
  [
    [5.8388, 118.1173],
    [5.5167, 117.8333],
    [5.0268, 118.3270],
    [4.6833, 118.2500],
    [4.2498, 117.8871]
  ],
  [
    [4.6833, 118.2500],
    [4.4817, 118.6111]
  ],
  // Interior Trunk (KK -> Tambunan -> Keningau -> Tenom -> Nabawan -> Kalabakan -> Tawau)
  [
    [5.9133, 116.1158],
    [5.6667, 116.3667],
    [5.3442, 116.1603],
    [5.1250, 115.9417],
    [5.3472, 115.7444]
  ],
  [
    [5.3442, 116.1603],
    [5.0333, 116.4500],
    [4.4167, 117.4833],
    [4.2498, 117.8871]
  ]
];
