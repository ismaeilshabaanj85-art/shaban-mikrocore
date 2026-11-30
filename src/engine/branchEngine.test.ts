import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRANCH_ONLINE_WINDOW_MS,
  aggregateMasterAndBranchPlans,
  aggregateMasterAndBranchVouchers,
  buildBranchOneLineConnectorScript,
  computeBranchStats,
  createCleanBranchRadiusData,
  isBranchRouterOnline,
} from './branchEngine';
import { RadiusPlan, RadiusSubBranch, RadiusVoucher } from '../types/mikrocore';

const samplePlan: RadiusPlan = {
  id: 'plan-1',
  name: 'Gold-8M',
  serviceMode: 'hotspot',
  downloadMbps: 8,
  uploadMbps: 4,
  validityMode: 'calendar',
  durationValue: 30,
  durationUnit: 'days',
  durationSeconds: 30 * 86400,
  dataQuotaGb: 20,
  sharedUsers: 1,
  price: 5,
  currency: 'USD',
  nightBoostEnabled: false,
  macLockEnabled: false,
  fupEnabled: false,
  rolloverEnabled: false,
  createdAt: '2026-11-30T00:00:00.000Z',
};

const makeVoucher = (
  code: string,
  status: RadiusVoucher['status'],
  price = 5
): RadiusVoucher => ({
  id: `v-${code}`,
  code,
  password: code,
  usernameOnly: true,
  planId: samplePlan.id,
  planName: samplePlan.name,
  serviceMode: 'hotspot',
  speedLabel: '8M/4M',
  validityMode: 'calendar',
  durationLabelAr: '30 يوم',
  durationLabelEn: '30d',
  durationSeconds: 30 * 86400,
  dataQuotaGb: 20,
  price,
  currency: 'USD',
  paymentType: 'cash',
  status,
  usedBytes: 0,
  uptimeSeconds: 0,
  createdAt: '2026-11-30T00:00:00.000Z',
});

test('isBranchRouterOnline enforces 60-second heartbeat window strictly', () => {
  const now = 1_700_000_000_000;
  assert.equal(BRANCH_ONLINE_WINDOW_MS, 60_000);
  assert.equal(isBranchRouterOnline(null, now), false);
  assert.equal(isBranchRouterOnline(now - 59_000, now), true);
  assert.equal(isBranchRouterOnline(now - 60_000, now), true);
  assert.equal(isBranchRouterOnline(now - 61_000, now), false);
});

test('createCleanBranchRadiusData creates isolated branch workspace with zero demo vouchers', () => {
  const clean = createCleanBranchRadiusData({
    branchId: 'br-north-1',
    branchName: 'فرع الشمال',
    inheritedPlans: [samplePlan],
  });
  assert.equal(clean.vouchers.length, 0);
  assert.equal(clean.subscribers.length, 0);
  assert.equal(clean.sessions.length, 0);
  assert.equal(clean.plans.length, 1);
  assert.equal(clean.plans[0].name, 'Gold-8M');
  assert.equal(clean.cardDesign.networkName, 'فرع الشمال');
});

test('computeBranchStats counts active, unused, expired cards and total sales without double counting synced cards', () => {
  const branch: RadiusSubBranch = {
    branchId: 'br-1',
    branchName: 'North Branch',
    username: 'sub_north',
    parentTenantUuid: 'master-1',
    status: 'active',
    createdAt: '2026-11-30T00:00:00.000Z',
    vouchers: [
      makeVoucher('MC-101', 'active', 5),
      makeVoucher('MC-102', 'active', 10),
      makeVoucher('MC-103', 'new', 5),
      makeVoucher('MC-104', 'expired', 5),
    ],
    cards: {
      // Duplicate of MC-101 should NOT double count
      'MC-101': {
        username: 'MC-101',
        password: 'MC-101',
        package: 'Gold-8M',
        service: 'hotspot',
        status: 'active',
        remaining_time_seconds: 1000,
        remaining_data_bytes: 0,
        expiration_date: '',
        created_at: '2026-11-30T00:00:00.000Z',
        price: 5,
        currency: 'USD',
        updatedAt: 1000,
      },
      // Additional imported card only in `cards` map should be included cleanly
      'MC-105': {
        username: 'MC-105',
        password: 'MC-105',
        package: 'Gold-8M',
        service: 'hotspot',
        status: 'new',
        remaining_time_seconds: 1000,
        remaining_data_bytes: 0,
        expiration_date: '',
        created_at: '2026-11-30T00:00:00.000Z',
        price: 5,
        currency: 'USD',
        updatedAt: 1000,
      },
    },
  };

  const stats = computeBranchStats(branch);
  assert.equal(stats.totalCards, 5);
  assert.equal(stats.activeCards, 2);
  assert.equal(stats.unusedCards, 2);
  assert.equal(stats.expiredOrBlockedCards, 1);
  // Active (5 + 10) + Expired (5) = 20 USD (unused cards are not yet sold)
  assert.equal(stats.primaryCurrency, 'USD');
  assert.equal(stats.primarySalesTotal, 20);
});

test('aggregateMasterAndBranchPlans and Vouchers filter accurately between All and specific branch', () => {
  const branchA: RadiusSubBranch = {
    branchId: 'br-a',
    branchName: 'فرع أ',
    username: 'sub_a',
    parentTenantUuid: 'master-1',
    status: 'active',
    createdAt: '2026-11-30T00:00:00.000Z',
    plans: [{ ...samplePlan, id: 'plan-a', name: 'Branch-A-Plan' }],
    vouchers: [makeVoucher('A-001', 'new'), makeVoucher('A-002', 'active')],
  };
  const branchB: RadiusSubBranch = {
    branchId: 'br-b',
    branchName: 'فرع ب',
    username: 'sub_b',
    parentTenantUuid: 'master-1',
    status: 'active',
    createdAt: '2026-11-30T00:00:00.000Z',
    plans: [{ ...samplePlan, id: 'plan-b', name: 'Branch-B-Plan' }],
    vouchers: [makeVoucher('B-001', 'new')],
  };

  const allPlans = aggregateMasterAndBranchPlans({
    masterPlans: [samplePlan],
    branches: [branchA, branchB],
    filterBranchId: 'all',
  });
  assert.equal(allPlans.length, 3);
  assert.equal(allPlans[1].branchName, 'فرع أ');

  const onlyAPlans = aggregateMasterAndBranchPlans({
    masterPlans: [samplePlan],
    branches: [branchA, branchB],
    filterBranchId: 'br-a',
  });
  assert.equal(onlyAPlans.length, 1);
  assert.equal(onlyAPlans[0].name, 'Branch-A-Plan');

  const allVouchers = aggregateMasterAndBranchVouchers({
    masterVouchers: [makeVoucher('M-001', 'new')],
    branches: [branchA, branchB],
    filterBranchId: 'all',
  });
  assert.equal(allVouchers.length, 4);

  const onlyBVouchers = aggregateMasterAndBranchVouchers({
    masterVouchers: [makeVoucher('M-001', 'new')],
    branches: [branchA, branchB],
    filterBranchId: 'br-b',
  });
  assert.equal(onlyBVouchers.length, 1);
  assert.equal(onlyBVouchers[0].code, 'B-001');
  assert.equal(onlyBVouchers[0].branchId, 'br-b');
});

test('buildBranchOneLineConnectorScript binds Cloud Agent, Cloud RADIUS 204.152.220.44, and branch bound_router_serial upload', () => {
  const script = buildBranchOneLineConnectorScript({
    osVersion: 'v7',
    parentTenantUuid: 'master-uuid-1',
    branchId: 'br_uuid_99',
    branchName: 'Al-Noor Branch',
  });

  assert.ok(script.includes('/routers/br_uuid_99/router_sandbox_1/telemetry.json'));
  assert.ok(script.includes('204.152.220.44'));
  assert.ok(script.includes('/radius_data/master-uuid-1/branches/br_uuid_99/bound_router_serial.json'));
});
