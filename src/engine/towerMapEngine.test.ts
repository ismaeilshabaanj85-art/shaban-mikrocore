import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SYRIA_QUICK_PLACES,
  TowerRecord,
  calculateBearingDeg,
  evaluateCustomerFeasibility,
  evaluateLosProfile,
  haversineDistanceMeters,
  isAzimuthWithinBeamwidth,
  matchOfflineSyriaPlaces,
  parseLocationInput,
  recommendCustomerDish,
} from './towerMapEngine';

test('SYRIA_QUICK_PLACES contains all 16 requested governorates & towns with valid Syria coordinates', () => {
  const required = [
    'دمشق',
    'ريف دمشق',
    'حلب',
    'حمص',
    'حماة',
    'اللاذقية',
    'طرطوس',
    'إدلب',
    'جسر الشغور',
    'الحميدية',
    'درعا',
    'السويداء',
    'دير الزور',
    'الرقة',
    'الحسكة',
    'القامشلي',
  ];
  for (const name of required) {
    const match = SYRIA_QUICK_PLACES.find((p) => p.labelAr === name);
    assert.ok(match, `Missing Syria quick-jump chip: ${name}`);
    assert.ok(match.lat >= 32 && match.lat <= 37.5, `Invalid lat for ${name}: ${match.lat}`);
    assert.ok(match.lng >= 35.5 && match.lng <= 42.5, `Invalid lng for ${name}: ${match.lng}`);
  }
  assert.ok(matchOfflineSyriaPlaces('جسر').some((p) => p.id === 'jisr_al_shughur'));
  assert.ok(matchOfflineSyriaPlaces('aleppo').some((p) => p.id === 'aleppo'));
});

test('parseLocationInput parses WhatsApp, Google Maps, embed, and raw coordinates', () => {
  assert.deepEqual(parseLocationInput('35.81234, 36.32456'), { lat: 35.81234, lng: 36.32456 });
  assert.deepEqual(
    parseLocationInput('https://maps.google.com/?q=35.8105,36.3199'),
    { lat: 35.8105, lng: 36.3199 }
  );
  assert.deepEqual(
    parseLocationInput('https://www.google.com/maps/@35.8211,36.3312,17z'),
    { lat: 35.8211, lng: 36.3312 }
  );
  assert.deepEqual(
    parseLocationInput('https://www.google.com/maps/place/foo!3d35.805!4d36.345!8m2'),
    { lat: 35.805, lng: 36.345 }
  );
  assert.deepEqual(
    parseLocationInput('https://www.google.com/maps/search/?api=1&query=35.81,36.32'),
    { lat: 35.81, lng: 36.32 }
  );
  assert.equal(parseLocationInput('not a coordinate'), null);
  assert.equal(parseLocationInput('120.5, 36.32'), null);
});

test('isAzimuthWithinBeamwidth handles 360° omni and north wraparound correctly', () => {
  assert.equal(isAzimuthWithinBeamwidth(210, 0, 360), true);
  assert.equal(isAzimuthWithinBeamwidth(350, 10, 60), true); // 20° offset <= 30°
  assert.equal(isAzimuthWithinBeamwidth(330, 10, 60), false); // 40° offset > 30°
  assert.equal(isAzimuthWithinBeamwidth(120, 90, 90), true);
  assert.equal(isAzimuthWithinBeamwidth(150, 90, 90), false);
});

test('haversineDistanceMeters and calculateBearingDeg produce expected Syria vectors', () => {
  const d = haversineDistanceMeters(35.81, 36.32, 35.82, 36.32);
  assert.ok(d > 1050 && d < 1150, `Expected ~1112m, got ${d}`);
  const b = calculateBearingDeg(35.81, 36.32, 35.82, 36.32);
  assert.ok(b < 1 || b > 359, `Expected due north (~0°), got ${b}`);
  assert.equal(recommendCustomerDish(1800), 'LiteBeam 5AC Gen2 (23dBi)');
  assert.equal(recommendCustomerDish(5000), 'PowerBeam 5AC 400 (25dBi)');
});

test('evaluateLosProfile detects terrain blockage and calculates extra mast meters', () => {
  const blockedProfile = evaluateLosProfile(
    [
      { distM: 0, lat: 35.81, lng: 36.32, terrainM: 100 },
      { distM: 1000, lat: 35.815, lng: 36.32, terrainM: 145 }, // Hill blocks ray at midpoint
      { distM: 2000, lat: 35.82, lng: 36.32, terrainM: 100 },
    ],
    20,
    10
  );
  assert.equal(blockedProfile.blocked, true);
  assert.ok(blockedProfile.maxObstructionM > 25);
  assert.ok(blockedProfile.extraMastMetersNeeded > 50);

  const clearProfile = evaluateLosProfile(
    [
      { distM: 0, lat: 35.81, lng: 36.32, terrainM: 100 },
      { distM: 1000, lat: 35.815, lng: 36.32, terrainM: 95 },
      { distM: 2000, lat: 35.82, lng: 36.32, terrainM: 100 },
    ],
    25,
    10
  );
  assert.equal(clearProfile.blocked, false);
  assert.equal(clearProfile.maxObstructionM, 0);
});

test('evaluateCustomerFeasibility ranks viable tower first and explains failure reasons', () => {
  const towers: TowerRecord[] = [
    {
      id: 't-wrong-angle',
      name: 'South Sector',
      lat: 35.81,
      lng: 36.32,
      heightM: 25,
      radiusKm: 5,
      azimuthDeg: 180,
      beamwidthDeg: 60,
    },
    {
      id: 't-viable',
      name: 'North Omni',
      lat: 35.81,
      lng: 36.32,
      heightM: 25,
      radiusKm: 5,
      azimuthDeg: 0,
      beamwidthDeg: 360,
    },
    {
      id: 't-far',
      name: 'Far Tower',
      lat: 35.95,
      lng: 36.32,
      heightM: 25,
      radiusKm: 2,
      azimuthDeg: 180,
      beamwidthDeg: 360,
    },
  ];
  const results = evaluateCustomerFeasibility(
    { lat: 35.825, lng: 36.32, label: 'Customer A', mastHeightM: 6 },
    towers,
    {}
  );
  assert.equal(results[0].tower.id, 't-viable');
  assert.equal(results[0].viable, true);
  assert.ok(results[0].summaryAr.includes('يمشي الحال'));

  const angleFail = results.find((r) => r.tower.id === 't-wrong-angle');
  assert.equal(angleFail?.viable, false);
  assert.ok(angleFail?.reasons.includes('outside_sector'));

  const rangeFail = results.find((r) => r.tower.id === 't-far');
  assert.equal(rangeFail?.viable, false);
  assert.ok(rangeFail?.reasons.includes('out_of_range'));
});
