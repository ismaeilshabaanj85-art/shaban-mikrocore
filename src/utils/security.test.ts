import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_INACTIVITY_TIMEOUT_MS,
  ADMIN_LOCKOUT_DURATION_MS,
  ADMIN_MAX_LOGIN_ATTEMPTS,
  createEmptyAdminLockoutState,
  evaluateAdminLoginFailure,
  evaluateLoginFailure,
  formatLockoutCountdown,
  generateCryptoSalt,
  getRemainingLockoutSeconds,
  getTenantStorageKey,
  hashSaltedSha256,
  isAdminSessionExpired,
  mergeAdminLockoutStates,
  sanitizeCliToken,
  sanitizeInput,
  sha256Hex,
  verifySaltedSha256,
} from './security';
import {
  canAccessPermissionsPanel,
  deriveAllowedModulesFromPermissions,
  filterDelegatableModulePermissions,
  filterDelegatablePermissions,
  getFirstAuthorizedModule,
  getModuleAccessLevel,
  getModuleGroupAccessLevel,
  intersectHierarchicalModulePermissions,
  intersectHierarchicalPermissions,
  isModuleAuthorized,
  isModuleGroupAuthorized,
  isModuleGroupReadOnly,
  isModuleReadOnly,
  resolvePermissionsMap,
} from './rbac';

test('salted SHA-256 hashes and verifies credentials securely with unique random salts', async () => {
  const saltA = generateCryptoSalt(16);
  const saltB = generateCryptoSalt(16);
  assert.equal(saltA.length, 32);
  assert.notEqual(saltA, saltB);

  const secret = 'NetworkAdmin#2026!';
  const hashA = await hashSaltedSha256(saltA, secret);
  const hashB = await hashSaltedSha256(saltB, secret);
  assert.notEqual(hashA, hashB);

  assert.equal(await verifySaltedSha256(saltA, secret, hashA), true);
  assert.equal(await verifySaltedSha256(saltA, 'WrongPass', hashA), false);
  assert.equal(await verifySaltedSha256('', secret, hashA), false);

  const deterministic = await sha256Hex('tenant-check');
  assert.equal(deterministic.length, 64);
});

test('sanitizeInput strips HTML tags, script tags, and javascript URLs', () => {
  const dirty = '<script>alert(1)</script>Hello <img onerror=alert(1)> javascript:void(0)';
  const clean = sanitizeInput(dirty);
  assert.equal(clean.includes('<script>'), false);
  assert.equal(clean.includes('javascript:'), false);
  assert.equal(clean.includes('onerror='), false);
  assert.equal(clean.includes('Hello'), true);
});

test('sanitizeCliToken strips shell/RouterOS injection characters', () => {
  assert.equal(sanitizeCliToken('ether1; /system reboot'), 'ether1/systemreboot');
  assert.equal(sanitizeCliToken('   ', 'fallback'), 'fallback');
});

test('customer brute-force protection locks login for 5m after 5 failed attempts', () => {
  let state = { failedAttempts: 0, lockedUntil: null as number | null };
  const t0 = 1_000_000;
  for (let i = 0; i < 4; i++) {
    state = evaluateLoginFailure(state, t0);
    assert.equal(state.lockedUntil, null);
  }
  state = evaluateLoginFailure(state, t0);
  assert.equal(state.failedAttempts, 5);
  assert.equal(state.lockedUntil, t0 + 5 * 60 * 1000);
  assert.equal(getRemainingLockoutSeconds(state, t0 + 15_000), 285);
  assert.equal(getRemainingLockoutSeconds(state, t0 + 5 * 60 * 1000 + 1_000), 0);
});

test('admin brute-force protection locks for 15 minutes after 3 failed attempts and logs timestamps', () => {
  assert.equal(ADMIN_MAX_LOGIN_ATTEMPTS, 3);
  assert.equal(ADMIN_LOCKOUT_DURATION_MS, 15 * 60 * 1000);

  let state = createEmptyAdminLockoutState();
  const t0 = 2_000_000;
  state = evaluateAdminLoginFailure(state, t0);
  assert.equal(state.failedAttempts, 1);
  assert.equal(state.lockedUntil, null);
  assert.equal(state.lastFailedAt, t0);

  state = evaluateAdminLoginFailure(state, t0 + 2_000);
  assert.equal(state.failedAttempts, 2);
  assert.equal(state.lockedUntil, null);

  state = evaluateAdminLoginFailure(state, t0 + 4_000);
  assert.equal(state.failedAttempts, 3);
  assert.equal(state.lockedUntil, t0 + 4_000 + ADMIN_LOCKOUT_DURATION_MS);
  assert.equal(state.lastFailedAt, t0 + 4_000);
  assert.equal(state.recentFailures.length, 3);

  const remSec = getRemainingLockoutSeconds(state, t0 + 4_000);
  assert.equal(remSec, 900);
  assert.equal(formatLockoutCountdown(remSec), '15:00');
  assert.equal(formatLockoutCountdown(899), '14:59');

  const merged = mergeAdminLockoutStates(createEmptyAdminLockoutState(), state, t0 + 5_000);
  assert.equal(merged.failedAttempts, 3);
  assert.equal(merged.lockedUntil, state.lockedUntil);
});

test('isAdminSessionExpired enforces 30-minute inactivity timeout cleanly', () => {
  assert.equal(ADMIN_INACTIVITY_TIMEOUT_MS, 30 * 60 * 1000);
  const t0 = 5_000_000;
  assert.equal(isAdminSessionExpired(null, t0), true);
  assert.equal(isAdminSessionExpired(t0, t0 + 29 * 60 * 1000), false);
  assert.equal(isAdminSessionExpired(t0, t0 + 30 * 60 * 1000), true);
});

test('getTenantStorageKey enforces strict multi-tenant namespace isolation', () => {
  const keyA = getTenantStorageKey('uuid-tenant-a', 'routers');
  const keyB = getTenantStorageKey('uuid-tenant-b', 'routers');
  assert.notEqual(keyA, keyB);
  assert.equal(keyA, 'mikrocore_tenant_uuid-tenant-a_routers');
});

test('RBAC authorization enforces allowedModules while preserving legacy full access and unlocked tools', () => {
  const legacyUser = { role: 'customer' as const, allowedModules: undefined };
  assert.equal(isModuleGroupAuthorized(legacyUser, 'mikrotik'), true);
  assert.equal(isModuleAuthorized(legacyUser, 'ftth_core'), true);

  const restrictedUser = { role: 'customer' as const, allowedModules: ['radius', 'ftth'] };
  assert.equal(isModuleAuthorized(restrictedUser, 'radius_vouchers'), true);
  assert.equal(isModuleAuthorized(restrictedUser, 'ftth_core'), true);
  assert.equal(isModuleAuthorized(restrictedUser, 'noc'), false);
  assert.equal(isModuleAuthorized(restrictedUser, 'cisco_vlans'), false);
  assert.equal(isModuleAuthorized(restrictedUser, 'towers'), false);
  // Public utility modules remain always unlocked
  assert.equal(isModuleAuthorized(restrictedUser, 'sandbox'), true);
  assert.equal(isModuleAuthorized(restrictedUser, 'calculator'), true);
  assert.equal(isModuleAuthorized(restrictedUser, 'guide'), true);
  assert.equal(getFirstAuthorizedModule(restrictedUser), 'radius_setup');
});

test('Multi-Vendor RBAC and 2-tier hierarchical delegation strip unlicensed parent modules', () => {
  const parentAllowed = ['mikrotik', 'radius', 'ubiquiti'] as const;
  const subAccount = {
    role: 'customer' as const,
    allowedModules: intersectHierarchicalPermissions([...parentAllowed], [
      'mikrotik',
      'ubiquiti',
      'pfsense',
      'huawei_zte',
      'cisco',
    ]),
  };

  assert.equal(isModuleAuthorized(subAccount, 'mikrotik_lab'), true);
  assert.equal(isModuleAuthorized(subAccount, 'ubiquiti_pro'), true);
  assert.equal(isModuleAuthorized(subAccount, 'pfsense_pro'), false);
  assert.equal(isModuleAuthorized(subAccount, 'huawei_zte_pro'), false);
  assert.equal(isModuleAuthorized(subAccount, 'cisco'), false);

  const delegated = filterDelegatablePermissions(['radius', 'pfsense'], ['radius', 'pfsense', 'ubiquiti', 'cisco']);
  assert.deepEqual(delegated, ['radius', 'pfsense']);
});

test('Permissions panel visibility is restricted exclusively to Super Admin and Master Distributors', () => {
  const admin = { role: 'superadmin' as const, accountType: 'standard' as const };
  const masterDistributor = { role: 'customer' as const, accountType: 'reseller' as const };
  const regularCustomer = { role: 'customer' as const, accountType: 'standard' as const };
  const subDistributor = {
    role: 'customer' as const,
    accountType: 'sub_reseller' as const,
    branchId: 'branch_01',
  };

  assert.equal(canAccessPermissionsPanel(admin), true);
  assert.equal(isModuleAuthorized(admin, 'rbac_center'), true);
  assert.equal(isModuleAuthorized(admin, 'admin'), true);

  assert.equal(canAccessPermissionsPanel(masterDistributor), true);
  assert.equal(isModuleAuthorized(masterDistributor, 'rbac_center'), true);
  assert.equal(isModuleAuthorized(masterDistributor, 'admin'), false);

  assert.equal(canAccessPermissionsPanel(regularCustomer), false);
  assert.equal(isModuleAuthorized(regularCustomer, 'rbac_center'), false);
  assert.equal(isModuleAuthorized(regularCustomer, 'admin'), false);

  assert.equal(canAccessPermissionsPanel(subDistributor), false);
  assert.equal(isModuleAuthorized(subDistributor, 'rbac_center'), false);
  assert.equal(isModuleAuthorized(subDistributor, 'admin'), false);
});

test('3-state RBAC supports full, view_only, and locked levels across modules and hierarchical delegation', () => {
  const observerUser = {
    role: 'customer' as const,
    accountType: 'sub_reseller' as const,
    branchId: 'obs_1',
    allowedModules: ['radius', 'mikrotik', 'ftth'],
    modulePermissions: {
      radius: 'view_only' as const,
      mikrotik: 'view_only' as const,
      ftth: 'full' as const,
      cisco: 'locked' as const,
    },
  };

  assert.equal(getModuleAccessLevel(observerUser, 'radius_vouchers'), 'view_only');
  assert.equal(isModuleAuthorized(observerUser, 'radius_vouchers'), true);
  assert.equal(isModuleReadOnly(observerUser, 'radius_vouchers'), true);
  assert.equal(isModuleReadOnly(observerUser, 'radius_reports'), true);
  assert.equal(isModuleGroupReadOnly(observerUser, 'mikrotik'), true);
  assert.equal(isModuleReadOnly(observerUser, 'daily_report'), true);
  assert.equal(getModuleAccessLevel(observerUser, 'ftth_core'), 'full');
  assert.equal(isModuleReadOnly(observerUser, 'ftth_core'), false);
  assert.equal(getModuleAccessLevel(observerUser, 'cisco_vlans'), 'locked');
  assert.equal(isModuleAuthorized(observerUser, 'cisco_vlans'), false);
  assert.equal(isModuleReadOnly(observerUser, 'cisco_vlans'), false);

  // Hierarchical capping prevents sub-account escalation above parent access level
  const delegated = filterDelegatableModulePermissions(
    { radius: 'view_only', mikrotik: 'full', cisco: 'locked', ftth: 'full' },
    ['radius', 'mikrotik', 'ftth'],
    { radius: 'full', mikrotik: 'view_only', cisco: 'full', ftth: 'locked' }
  );
  assert.equal(delegated.radius, 'view_only');
  assert.equal(delegated.mikrotik, 'view_only');
  assert.equal(delegated.cisco, 'locked');
  assert.equal(delegated.ftth, 'locked');

  const intersected = intersectHierarchicalModulePermissions({
    parentModulePermissions: { radius: 'view_only', mikrotik: 'full', ftth: 'locked' },
    parentAllowedModules: ['radius', 'mikrotik'],
    childModulePermissions: { radius: 'full', mikrotik: 'view_only', ftth: 'full' },
    childAllowedModules: ['radius', 'mikrotik', 'ftth'],
  });
  assert.equal(intersected.modulePermissions?.radius, 'view_only');
  assert.equal(intersected.modulePermissions?.mikrotik, 'view_only');
  assert.equal(intersected.modulePermissions?.ftth, 'locked');
  assert.deepEqual(intersected.allowedModules?.includes('radius'), true);
  assert.deepEqual(intersected.allowedModules?.includes('ftth'), false);

  const resolved = resolvePermissionsMap({ radius: 'view_only' }, ['radius', 'ftth']);
  assert.equal(resolved.radius, 'view_only');
  assert.equal(resolved.ftth, 'full');
  assert.equal(resolved.cisco, 'locked');
  const derivedAllowed = deriveAllowedModulesFromPermissions(resolved);
  assert.deepEqual(derivedAllowed, ['radius', 'ftth']);
  assert.equal(getModuleGroupAccessLevel(observerUser, 'radius'), 'view_only');
});
