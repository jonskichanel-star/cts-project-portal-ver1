/**
 * Sabah Administrative Divisions and Official Districts
 * Sabah, Malaysia is divided into 5 administrative divisions comprising 27 official districts.
 */

export interface SabahDivisionGroup {
  division: string;
  districts: string[];
}

export const SABAH_DISTRICTS_BY_DIVISION: SabahDivisionGroup[] = [
  {
    division: 'West Coast Division (Bahagian Pantai Barat)',
    districts: [
      'Kota Kinabalu',
      'Penampang',
      'Putatan',
      'Tuaran',
      'Papar',
      'Kota Belud',
      'Ranau'
    ]
  },
  {
    division: 'Sandakan Division (Bahagian Sandakan)',
    districts: [
      'Sandakan',
      'Kinabatangan',
      'Beluran',
      'Telupid',
      'Tongod'
    ]
  },
  {
    division: 'Tawau Division (Bahagian Tawau)',
    districts: [
      'Tawau',
      'Lahad Datu',
      'Semporna',
      'Kunak',
      'Kalabakan'
    ]
  },
  {
    division: 'Interior Division (Bahagian Pedalaman)',
    districts: [
      'Keningau',
      'Tambunan',
      'Tenom',
      'Nabawan',
      'Beaufort',
      'Kuala Penyu',
      'Sipitang'
    ]
  },
  {
    division: 'Kudat Division (Bahagian Kudat)',
    districts: [
      'Kudat',
      'Kota Marudu',
      'Pitas'
    ]
  }
];

// All Sabah official districts in alphabetical order
export const ALL_SABAH_DISTRICTS: string[] = [
  'Beaufort',
  'Beluran',
  'Kalabakan',
  'Keningau',
  'Kinabatangan',
  'Kota Belud',
  'Kota Kinabalu',
  'Kota Marudu',
  'Kuala Penyu',
  'Kudat',
  'Kunak',
  'Lahad Datu',
  'Nabawan',
  'Papar',
  'Penampang',
  'Pitas',
  'Putatan',
  'Ranau',
  'Sandakan',
  'Semporna',
  'Sipitang',
  'Tambunan',
  'Tawau',
  'Telupid',
  'Tenom',
  'Tongod',
  'Tuaran'
];

// Realistic geographical coordinates for Sabah districts (WGS84)
export const SABAH_DISTRICT_COORDINATES: Record<string, { lat: number; lng: number }> = {
  'Kota Kinabalu': { lat: 5.9804, lng: 116.0735 },
  'Penampang': { lat: 5.9133, lng: 116.1158 },
  'Putatan': { lat: 5.8942, lng: 116.0483 },
  'Tuaran': { lat: 6.1806, lng: 116.2306 },
  'Papar': { lat: 5.7333, lng: 115.9333 },
  'Kota Belud': { lat: 6.3500, lng: 116.4333 },
  'Ranau': { lat: 5.9536, lng: 116.6644 },
  'Sandakan': { lat: 5.8388, lng: 118.1173 },
  'Kinabatangan': { lat: 5.5167, lng: 117.8333 },
  'Beluran': { lat: 5.8833, lng: 117.5500 },
  'Telupid': { lat: 5.6272, lng: 117.1264 },
  'Tongod': { lat: 5.2667, lng: 116.9667 },
  'Tawau': { lat: 4.2498, lng: 117.8871 },
  'Lahad Datu': { lat: 5.0268, lng: 118.3270 },
  'Semporna': { lat: 4.4817, lng: 118.6111 },
  'Kunak': { lat: 4.6833, lng: 118.2500 },
  'Kalabakan': { lat: 4.4167, lng: 117.4833 },
  'Keningau': { lat: 5.3442, lng: 116.1603 },
  'Tambunan': { lat: 5.6667, lng: 116.3667 },
  'Tenom': { lat: 5.1250, lng: 115.9417 },
  'Nabawan': { lat: 5.0333, lng: 116.4500 },
  'Beaufort': { lat: 5.3472, lng: 115.7444 },
  'Kuala Penyu': { lat: 5.5722, lng: 115.5972 },
  'Sipitang': { lat: 5.0833, lng: 115.5500 },
  'Kudat': { lat: 6.8837, lng: 116.8475 },
  'Kota Marudu': { lat: 6.4967, lng: 116.7672 },
  'Pitas': { lat: 6.7117, lng: 117.0094 }
};
