export type MapTileLayerId = 'hybrid' | 'satellite' | 'esri_satellite' | 'streets';

export type SectorBeamwidthDeg = 60 | 90 | 120 | 360;

export interface TowerRecord {
  id: string;
  name: string;
  lat: number;
  lng: number;
  heightM: number;
  radiusKm: number;
  azimuthDeg: number; // 0..360
  beamwidthDeg: SectorBeamwidthDeg;
  frequencyGhz?: number;
  notes?: string;
}

export interface TowerLinkRecord {
  id: string;
  fromTowerId: string;
  toTowerId: string;
  label?: string;
  frequencyGhz?: string;
}

export interface CustomerPin {
  lat: number;
  lng: number;
  label: string;
  mastHeightM: number;
  sourceUrl?: string;
}

export interface ElevationSamplePoint {
  distM: number;
  lat: number;
  lng: number;
  terrainM: number;
}

export interface LosProfilePoint {
  distM: number;
  terrainM: number;
  losM: number;
  fresnelBottomM: number;
  clearanceM: number;
  blocked: boolean;
}

export interface LosEvaluation {
  blocked: boolean;
  fresnelWarning: boolean;
  maxObstructionM: number;
  extraMastMetersNeeded: number;
  worstDistM: number;
  source: 'open_elevation' | 'offline_fallback';
  points: LosProfilePoint[];
}

export type FeasibilityReasonCode =
  | 'ok'
  | 'out_of_range'
  | 'outside_sector'
  | 'terrain_blocked';

export interface TowerFeasibilityResult {
  tower: TowerRecord;
  viable: boolean;
  distanceM: number;
  distanceKm: number;
  bearingFromTowerToCustomerDeg: number;
  bearingFromCustomerToTowerDeg: number;
  cardinalAr: string;
  cardinalEn: string;
  inRange: boolean;
  inSector: boolean;
  angleOffsetDeg: number;
  recommendedDish: string;
  los: LosEvaluation;
  reasons: FeasibilityReasonCode[];
  summaryAr: string;
  summaryEn: string;
}

export interface TowerMapPersistedState {
  towers: TowerRecord[];
  links: TowerLinkRecord[];
  customerPin: CustomerPin | null;
}

export interface SyriaPlaceResult {
  id: string;
  labelAr: string;
  labelEn: string;
  lat: number;
  lng: number;
  zoom?: number;
  source: 'preset' | 'nominatim';
}

export const SYRIA_DEFAULT_CENTER: [number, number] = [35.81, 36.32];
export const SYRIA_DEFAULT_ZOOM = 13;

export const SYRIA_QUICK_PLACES: SyriaPlaceResult[] = [
  { id: 'damascus', labelAr: 'دمشق', labelEn: 'Damascus', lat: 33.5138, lng: 36.2765, zoom: 13, source: 'preset' },
  { id: 'rif_dimashq', labelAr: 'ريف دمشق', labelEn: 'Rif Dimashq', lat: 33.5718, lng: 36.4027, zoom: 13, source: 'preset' },
  { id: 'aleppo', labelAr: 'حلب', labelEn: 'Aleppo', lat: 36.2021, lng: 37.1343, zoom: 13, source: 'preset' },
  { id: 'homs', labelAr: 'حمص', labelEn: 'Homs', lat: 34.7324, lng: 36.7137, zoom: 13, source: 'preset' },
  { id: 'hama', labelAr: 'حماة', labelEn: 'Hama', lat: 35.1318, lng: 36.7578, zoom: 13, source: 'preset' },
  { id: 'latakia', labelAr: 'اللاذقية', labelEn: 'Latakia', lat: 35.5317, lng: 35.7901, zoom: 13, source: 'preset' },
  { id: 'tartus', labelAr: 'طرطوس', labelEn: 'Tartus', lat: 34.8959, lng: 35.8867, zoom: 13, source: 'preset' },
  { id: 'idlib', labelAr: 'إدلب', labelEn: 'Idlib', lat: 35.9306, lng: 36.6339, zoom: 13, source: 'preset' },
  { id: 'jisr_al_shughur', labelAr: 'جسر الشغور', labelEn: 'Jisr al-Shughur', lat: 35.8142, lng: 36.3198, zoom: 14, source: 'preset' },
  { id: 'al_hamidiyah', labelAr: 'الحميدية', labelEn: 'Al-Hamidiyah', lat: 35.8333, lng: 36.3333, zoom: 15, source: 'preset' },
  { id: 'daraa', labelAr: 'درعا', labelEn: 'Daraa', lat: 32.6189, lng: 36.1021, zoom: 13, source: 'preset' },
  { id: 'suwayda', labelAr: 'السويداء', labelEn: 'Suwayda', lat: 32.7089, lng: 36.5695, zoom: 13, source: 'preset' },
  { id: 'deir_ez_zor', labelAr: 'دير الزور', labelEn: 'Deir ez-Zor', lat: 35.3359, lng: 40.1408, zoom: 13, source: 'preset' },
  { id: 'raqqa', labelAr: 'الرقة', labelEn: 'Raqqa', lat: 35.9594, lng: 39.0094, zoom: 13, source: 'preset' },
  { id: 'hasakah', labelAr: 'الحسكة', labelEn: 'Hasakah', lat: 36.5024, lng: 40.7477, zoom: 13, source: 'preset' },
  { id: 'qamishli', labelAr: 'القامشلي', labelEn: 'Qamishli', lat: 37.0531, lng: 41.2248, zoom: 13, source: 'preset' },
];

export function matchOfflineSyriaPlaces(query: string): SyriaPlaceResult[] {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  return SYRIA_QUICK_PLACES.filter(
    (p) => p.labelAr.toLowerCase().includes(q) || p.labelEn.toLowerCase().includes(q)
  );
}

export async function searchSyriaPlace(
  rawQuery: string,
  timeoutMs: number = 6500
): Promise<{
  results: SyriaPlaceResult[];
  source: 'nominatim' | 'offline_fallback';
}> {
  const query = String(rawQuery || '').trim();
  if (!query) return { results: [], source: 'offline_fallback' };

  const offlineMatches = matchOfflineSyriaPlaces(query);
  if (typeof fetch === 'undefined') {
    return { results: offlineMatches, source: 'offline_fallback' };
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=sy&limit=6&accept-language=ar,en&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      method: 'GET',
      signal: controller?.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return { results: offlineMatches, source: 'offline_fallback' };
    }
    const rows = (await res.json()) as Array<{
      place_id?: number | string;
      display_name?: string;
      lat?: string;
      lon?: string;
    }>;
    if (!Array.isArray(rows) || rows.length === 0) {
      return { results: offlineMatches, source: 'nominatim' };
    }
    const remote: SyriaPlaceResult[] = [];
    for (const row of rows) {
      const lat = Number(row.lat);
      const lng = Number(row.lon);
      if (!isValidLatLng(lat, lng)) continue;
      const name = String(row.display_name || query).trim();
      remote.push({
        id: `nom-${row.place_id ?? `${lat}-${lng}`}`,
        labelAr: name,
        labelEn: name,
        lat,
        lng,
        zoom: 17,
        source: 'nominatim',
      });
    }
    return { results: remote.length > 0 ? remote : offlineMatches, source: 'nominatim' };
  } catch {
    return { results: offlineMatches, source: 'offline_fallback' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const GOOGLE_TILE_LAYERS: Record<
  MapTileLayerId,
  {
    id: MapTileLayerId;
    labelAr: string;
    labelEn: string;
    url: string;
    attribution: string;
  }
> = {
  hybrid: {
    id: 'hybrid',
    labelAr: 'القمر الصناعي + الشوارع (Hybrid)',
    labelEn: 'Google Hybrid',
    url: 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
    attribution: '© Google Maps Hybrid',
  },
  satellite: {
    id: 'satellite',
    labelAr: 'القمر الصناعي الصافي (Satellite)',
    labelEn: 'Google Satellite',
    url: 'https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    attribution: '© Google Maps Satellite',
  },
  esri_satellite: {
    id: 'esri_satellite',
    labelAr: 'قمر صناعي Esri HD',
    labelEn: 'Esri HD Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '© Esri World Imagery',
  },
  streets: {
    id: 'streets',
    labelAr: 'الخريطة العادية (Streets)',
    labelEn: 'Google Streets',
    url: 'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
    attribution: '© Google Maps Streets',
  },
};

export const DEFAULT_STARTER_TOWERS: TowerRecord[] = [
  {
    id: 'tower-central-1',
    name: 'برج المركز الرئيسي',
    lat: 35.8142,
    lng: 36.3185,
    heightM: 28,
    radiusKm: 6,
    azimuthDeg: 120,
    beamwidthDeg: 120,
    frequencyGhz: 5.8,
    notes: 'Main POP - RocketPrism 5AC Gen2',
  },
  {
    id: 'tower-north-2',
    name: 'برج التلة الشمالي',
    lat: 35.8295,
    lng: 36.3042,
    heightM: 32,
    radiusKm: 8,
    azimuthDeg: 180,
    beamwidthDeg: 360,
    frequencyGhz: 5.8,
    notes: 'Omni / 3x 120° Sectors Relay',
  },
  {
    id: 'tower-east-3',
    name: 'برج الشرقية',
    lat: 35.8045,
    lng: 36.3428,
    heightM: 22,
    radiusKm: 5,
    azimuthDeg: 270,
    beamwidthDeg: 90,
    frequencyGhz: 5.8,
    notes: 'Sector facing west neighborhood',
  },
];

export const DEFAULT_STARTER_LINKS: TowerLinkRecord[] = [
  {
    id: 'link-1-2',
    fromTowerId: 'tower-central-1',
    toTowerId: 'tower-north-2',
    label: 'PtP AirFiber 5XHD',
    frequencyGhz: '5.8 GHz',
  },
  {
    id: 'link-1-3',
    fromTowerId: 'tower-central-1',
    toTowerId: 'tower-east-3',
    label: 'PtP PowerBeam 5AC',
    frequencyGhz: '5.8 GHz',
  },
];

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
 * Parses Google Maps / WhatsApp location URLs or raw coordinates into { lat, lng }.
 * Supports: ?q=lat,lng, &query=lat,lng, @lat,lng, !3dlat!4dlng, ll=lat,lng, center=lat,lng, and raw "lat, lng".
 */
export function parseLocationInput(rawInput: string): { lat: number; lng: number } | null {
  const input = String(rawInput || '').trim();
  if (!input) return null;

  const patterns: RegExp[] = [
    // Google Maps embed !3dLAT!4dLNG
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/i,
    // Google Maps @LAT,LNG
    /@(-?\d+(?:\.\d+)?)\s*[,،]\s*(-?\d+(?:\.\d+)?)/,
    // Query params q=, query=, ll=, center=, destination=, loc:
    /[?&](?:q|query|ll|center|destination|daddr|saddr)=(?:loc:)?(-?\d+(?:\.\d+)?)\s*(?:,|%2C|،|\s)\s*(-?\d+(?:\.\d+)?)/i,
    // geo:LAT,LNG
    /geo:(-?\d+(?:\.\d+)?)\s*[,،]\s*(-?\d+(?:\.\d+)?)/i,
    // Raw "lat, lng" or "lat lng"
    /^\s*(-?\d+(?:\.\d+)?)\s*[,،;\s]+\s*(-?\d+(?:\.\d+)?)\s*$/,
  ];

  for (const regex of patterns) {
    const match = input.match(regex);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (isValidLatLng(lat, lng)) {
        return { lat, lng };
      }
    }
  }

  return null;
}

export function buildGoogleMapsShareUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

const EARTH_RADIUS_M = 6371000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

export function calculateBearingDeg(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLambda = toRad(lng2 - lng1);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const theta = Math.atan2(y, x);
  return (toDeg(theta) + 360) % 360;
}

export function normalizeAzimuth(deg: number): number {
  const n = Number(deg);
  if (!Number.isFinite(n)) return 0;
  return ((n % 360) + 360) % 360;
}

export function smallestAngleDiffDeg(a: number, b: number): number {
  const diff = Math.abs(normalizeAzimuth(a) - normalizeAzimuth(b));
  return diff > 180 ? 360 - diff : diff;
}

export function isAzimuthWithinBeamwidth(
  bearingFromTowerDeg: number,
  towerAzimuthDeg: number,
  beamwidthDeg: number
): boolean {
  if (beamwidthDeg >= 360) return true;
  const diff = smallestAngleDiffDeg(bearingFromTowerDeg, towerAzimuthDeg);
  return diff <= beamwidthDeg / 2 + 0.001;
}

export function azimuthToCardinal(deg: number): { ar: string; en: string } {
  const dirs = [
    { ar: 'شمال', en: 'N' },
    { ar: 'شمال شرق', en: 'NE' },
    { ar: 'شرق', en: 'E' },
    { ar: 'جنوب شرق', en: 'SE' },
    { ar: 'جنوب', en: 'S' },
    { ar: 'جنوب غرب', en: 'SW' },
    { ar: 'غرب', en: 'W' },
    { ar: 'شمال غرب', en: 'NW' },
  ];
  const idx = Math.round(normalizeAzimuth(deg) / 45) % 8;
  return dirs[idx];
}

export function recommendCustomerDish(distanceMeters: number): string {
  if (distanceMeters <= 2500) return 'LiteBeam 5AC Gen2 (23dBi)';
  if (distanceMeters <= 7000) return 'PowerBeam 5AC 400 (25dBi)';
  if (distanceMeters <= 15000) return 'PowerBeam 5AC 500 (27dBi)';
  return 'RocketDish 5G-30 / Mimosa C5x (30dBi)';
}

export function formatDistanceLabel(distanceMeters: number): string {
  if (distanceMeters < 1000) {
    return `${Math.round(distanceMeters)} m`;
  }
  return `${(distanceMeters / 1000).toFixed(2)} km`;
}

export function sampleLinePoints(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
  steps: number = 14
): Array<{ distM: number; lat: number; lng: number }> {
  const safeSteps = Math.max(2, Math.min(32, Math.round(steps)));
  const totalM = haversineDistanceMeters(lat1, lng1, lat2, lng2);
  const out: Array<{ distM: number; lat: number; lng: number }> = [];
  for (let i = 0; i <= safeSteps; i++) {
    const t = i / safeSteps;
    out.push({
      distM: totalM * t,
      lat: lat1 + (lat2 - lat1) * t,
      lng: lng1 + (lng2 - lng1) * t,
    });
  }
  return out;
}

export async function fetchElevationProfile(
  samples: Array<{ distM: number; lat: number; lng: number }>,
  timeoutMs: number = 6500
): Promise<{
  points: ElevationSamplePoint[];
  source: 'open_elevation' | 'offline_fallback';
}> {
  const fallback = samples.map((s) => ({ ...s, terrainM: 0 }));
  if (typeof fetch === 'undefined' || samples.length === 0) {
    return { points: fallback, source: 'offline_fallback' };
  }

  const locationsParam = samples
    .map((s) => `${s.lat.toFixed(5)},${s.lng.toFixed(5)}`)
    .join('|');
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const res = await fetch(
      `https://api.open-elevation.com/api/v1/lookup?locations=${encodeURIComponent(locationsParam)}`,
      {
        method: 'GET',
        signal: controller?.signal,
        headers: { Accept: 'application/json' },
      }
    );
    if (!res.ok) {
      return { points: fallback, source: 'offline_fallback' };
    }
    const json = (await res.json()) as {
      results?: Array<{ elevation?: number }>;
    };
    if (!Array.isArray(json.results) || json.results.length !== samples.length) {
      return { points: fallback, source: 'offline_fallback' };
    }
    const points: ElevationSamplePoint[] = samples.map((s, idx) => ({
      ...s,
      terrainM: Number.isFinite(Number(json.results?.[idx]?.elevation))
        ? Number(json.results?.[idx]?.elevation)
        : 0,
    }));
    return { points, source: 'open_elevation' };
  } catch {
    return { points: fallback, source: 'offline_fallback' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Evaluates Line-of-Sight clearance + earth curvature + 60% Fresnel Zone (5.8 GHz)
 * across an elevation profile from tower (index 0) to customer (last index).
 */
export function evaluateLosProfile(
  samples: ElevationSamplePoint[],
  towerHeightM: number,
  customerMastM: number,
  source: 'open_elevation' | 'offline_fallback' = 'open_elevation',
  frequencyGhz: number = 5.8
): LosEvaluation {
  if (samples.length < 2) {
    return {
      blocked: false,
      fresnelWarning: false,
      maxObstructionM: 0,
      extraMastMetersNeeded: 0,
      worstDistM: 0,
      source,
      points: [],
    };
  }

  const totalM = Math.max(1, samples[samples.length - 1].distM);
  const startElev = samples[0].terrainM + Math.max(1, towerHeightM);
  const endElev = samples[samples.length - 1].terrainM + Math.max(1, customerMastM);

  const safeFreq = Math.max(0.9, frequencyGhz || 5.8);
  const totalKm = totalM / 1000;
  // Effective Earth radius with k = 4/3 refraction factor
  const effectiveEarthDiameterKm = 2 * 6371 * (4 / 3);

  let maxObstructionM = 0;
  let extraMastMetersNeeded = 0;
  let worstDistM = 0;
  let fresnelWarning = false;
  const points: LosProfilePoint[] = [];

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const ratio = totalM > 0 ? Math.max(0, Math.min(1, s.distM / totalM)) : 0;
    const losM = startElev + (endElev - startElev) * ratio;

    const d1Km = s.distM / 1000;
    const d2Km = Math.max(0, totalKm - d1Km);
    const bulgeM =
      totalKm > 0.2 ? ((d1Km * d2Km) / effectiveEarthDiameterKm) * 1000 : 0;
    const fresnel60M =
      totalKm > 0.05 && d1Km > 0 && d2Km > 0
        ? 0.6 * 17.32 * Math.sqrt((d1Km * d2Km) / (safeFreq * totalKm))
        : 0;

    const terrainWithBulge = s.terrainM + bulgeM;
    const fresnelBottomM = losM - fresnel60M;
    const isEndpoint = i === 0 || i === samples.length - 1;
    const directClearanceM = losM - terrainWithBulge;

    if (!isEndpoint && directClearanceM < 0) {
      const obstruction = -directClearanceM;
      if (obstruction > maxObstructionM) {
        maxObstructionM = obstruction;
        worstDistM = s.distM;
      }
      // Extra customer mast height needed to raise LOS ray at ratio `ratio` above obstacle + 2m safety
      const requiredExtraAtCustomer = (obstruction + 2) / Math.max(0.12, ratio);
      if (requiredExtraAtCustomer > extraMastMetersNeeded) {
        extraMastMetersNeeded = requiredExtraAtCustomer;
      }
    } else if (!isEndpoint && terrainWithBulge > fresnelBottomM) {
      fresnelWarning = true;
    }

    points.push({
      distM: s.distM,
      terrainM: s.terrainM,
      losM,
      fresnelBottomM,
      clearanceM: directClearanceM,
      blocked: !isEndpoint && directClearanceM < 0,
    });
  }

  return {
    blocked: maxObstructionM > 0,
    fresnelWarning,
    maxObstructionM: Math.round(maxObstructionM * 10) / 10,
    extraMastMetersNeeded: Math.ceil(extraMastMetersNeeded),
    worstDistM,
    source,
    points,
  };
}

export function evaluateCustomerFeasibility(
  customer: CustomerPin,
  towers: TowerRecord[],
  profilesByTowerId: Record<
    string,
    { points: ElevationSamplePoint[]; source: 'open_elevation' | 'offline_fallback' }
  >
): TowerFeasibilityResult[] {
  const results: TowerFeasibilityResult[] = towers.map((tower) => {
    const distanceM = haversineDistanceMeters(
      tower.lat,
      tower.lng,
      customer.lat,
      customer.lng
    );
    const distanceKm = distanceM / 1000;
    const bearingFromTowerToCustomerDeg = calculateBearingDeg(
      tower.lat,
      tower.lng,
      customer.lat,
      customer.lng
    );
    const bearingFromCustomerToTowerDeg = calculateBearingDeg(
      customer.lat,
      customer.lng,
      tower.lat,
      tower.lng
    );
    const cardinal = azimuthToCardinal(bearingFromCustomerToTowerDeg);
    const inRange = distanceKm <= Math.max(0.1, tower.radiusKm);
    const inSector = isAzimuthWithinBeamwidth(
      bearingFromTowerToCustomerDeg,
      tower.azimuthDeg,
      tower.beamwidthDeg
    );
    const angleOffsetDeg =
      tower.beamwidthDeg >= 360
        ? 0
        : Math.round(
            smallestAngleDiffDeg(bearingFromTowerToCustomerDeg, tower.azimuthDeg)
          );

    const profile = profilesByTowerId[tower.id];
    const samples =
      profile?.points ??
      sampleLinePoints(tower.lat, tower.lng, customer.lat, customer.lng, 10).map(
        (p) => ({ ...p, terrainM: 0 })
      );
    const los = evaluateLosProfile(
      samples,
      tower.heightM,
      customer.mastHeightM,
      profile?.source ?? 'offline_fallback',
      tower.frequencyGhz || 5.8
    );

    const reasons: FeasibilityReasonCode[] = [];
    if (!inRange) reasons.push('out_of_range');
    if (!inSector) reasons.push('outside_sector');
    if (los.blocked) reasons.push('terrain_blocked');
    const viable = reasons.length === 0;
    if (viable) reasons.push('ok');

    const dish = recommendCustomerDish(distanceM);
    let summaryAr = `يمشي الحال 🟢 — المسافة ${formatDistanceLabel(distanceM)} باتجاه ${cardinal.ar} (${Math.round(bearingFromCustomerToTowerDeg)}°)، الصحن المقترح: ${dish}`;
    let summaryEn = `Viable 🟢 — ${formatDistanceLabel(distanceM)} facing ${cardinal.en} (${Math.round(bearingFromCustomerToTowerDeg)}°), suggested dish: ${dish}`;

    if (!viable) {
      const arParts: string[] = [];
      const enParts: string[] = [];
      if (!inRange) {
        arParts.push(`خارج نطاق التغطية (${distanceKm.toFixed(2)} كم > ${tower.radiusKm} كم)`);
        enParts.push(`Out of range (${distanceKm.toFixed(2)} km > ${tower.radiusKm} km)`);
      }
      if (!inSector) {
        arParts.push(
          `خارج زاوية السيكتور (انحراف ${angleOffsetDeg}° عن مركز ${tower.azimuthDeg}° بعرض ${tower.beamwidthDeg}°)`
        );
        enParts.push(
          `Outside sector angle (${angleOffsetDeg}° offset from ${tower.azimuthDeg}°, beam ${tower.beamwidthDeg}°)`
        );
      }
      if (los.blocked) {
        arParts.push(
          `عائق تضاريسي يحجب الرؤية المباشرة بمقدار ${los.maxObstructionM} م (يحتاج رفع الماست +${los.extraMastMetersNeeded} م إضافية)`
        );
        enParts.push(
          `Terrain blocks Line-of-Sight by ${los.maxObstructionM} m (add +${los.extraMastMetersNeeded} m mast height)`
        );
      }
      summaryAr = `ما بيمشي الحال 🔴 — ${arParts.join(' · ')}`;
      summaryEn = `Not Viable 🔴 — ${enParts.join(' · ')}`;
    }

    return {
      tower,
      viable,
      distanceM,
      distanceKm,
      bearingFromTowerToCustomerDeg,
      bearingFromCustomerToTowerDeg,
      cardinalAr: cardinal.ar,
      cardinalEn: cardinal.en,
      inRange,
      inSector,
      angleOffsetDeg,
      recommendedDish: dish,
      los,
      reasons,
      summaryAr,
      summaryEn,
    };
  });

  // Sort viable towers first (by shortest distance), then non-viable by fewest failure reasons & shortest distance
  return results.sort((a, b) => {
    if (a.viable !== b.viable) return a.viable ? -1 : 1;
    if (!a.viable && a.reasons.length !== b.reasons.length) {
      return a.reasons.length - b.reasons.length;
    }
    return a.distanceM - b.distanceM;
  });
}

function destinationPoint(
  lat: number,
  lng: number,
  bearingDeg: number,
  distanceKm: number
): [number, number] {
  const angDist = (distanceKm * 1000) / EARTH_RADIUS_M;
  const brng = toRad(bearingDeg);
  const phi1 = toRad(lat);
  const lambda1 = toRad(lng);

  const phi2 = Math.asin(
    Math.sin(phi1) * Math.cos(angDist) +
      Math.cos(phi1) * Math.sin(angDist) * Math.cos(brng)
  );
  const lambda2 =
    lambda1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(angDist) * Math.cos(phi1),
      Math.cos(angDist) - Math.sin(phi1) * Math.sin(phi2)
    );
  return [toDeg(phi2), toDeg(lambda2)];
}

/**
 * Generates Leaflet polygon vertices for a directional sector pie wedge.
 */
export function buildSectorPolygonPoints(
  lat: number,
  lng: number,
  radiusKm: number,
  azimuthDeg: number,
  beamwidthDeg: number,
  steps: number = 28
): Array<[number, number]> {
  const start = azimuthDeg - beamwidthDeg / 2;
  const pts: Array<[number, number]> = [[lat, lng]];
  for (let i = 0; i <= steps; i++) {
    const deg = start + (beamwidthDeg * i) / steps;
    pts.push(destinationPoint(lat, lng, deg, Math.max(0.05, radiusKm)));
  }
  pts.push([lat, lng]);
  return pts;
}

function getStorageKey(tenantUuid: string): string {
  const safe = String(tenantUuid || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `mikrocore_tower_map_v1_${safe}`;
}

export function loadTowerMapState(tenantUuid: string): TowerMapPersistedState {
  try {
    const raw = localStorage.getItem(getStorageKey(tenantUuid));
    if (!raw) {
      return {
        towers: DEFAULT_STARTER_TOWERS,
        links: DEFAULT_STARTER_LINKS,
        customerPin: null,
      };
    }
    const parsed = JSON.parse(raw) as Partial<TowerMapPersistedState>;
    const towers = Array.isArray(parsed.towers) ? parsed.towers : DEFAULT_STARTER_TOWERS;
    const links = Array.isArray(parsed.links) ? parsed.links : DEFAULT_STARTER_LINKS;
    const customerPin =
      parsed.customerPin &&
      isValidLatLng(Number(parsed.customerPin.lat), Number(parsed.customerPin.lng))
        ? parsed.customerPin
        : null;
    return { towers, links, customerPin };
  } catch {
    return {
      towers: DEFAULT_STARTER_TOWERS,
      links: DEFAULT_STARTER_LINKS,
      customerPin: null,
    };
  }
}

export function saveTowerMapState(tenantUuid: string, state: TowerMapPersistedState): void {
  try {
    localStorage.setItem(getStorageKey(tenantUuid), JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}
