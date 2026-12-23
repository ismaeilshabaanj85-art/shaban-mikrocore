import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TUTORIAL_CATEGORIES,
  VIDEO_TUTORIALS_CATALOG,
  filterTutorials,
  formatTutorialDuration,
  getTutorialById,
  getTutorialIdForView,
  getTutorialTotalSeconds,
  isSafeHttpUrl,
} from './videoTutorialsEngine';

test('video catalog includes mandatory Mimosa, Cloud VPN, airOS 8, and Ismaeil NTH tutorials', () => {
  const ids = new Set(VIDEO_TUTORIALS_CATALOG.map((t) => t.id));
  assert.ok(ids.has('cloud_agent_vpn_radius'));
  assert.ok(ids.has('ismaeil_nth_lb'));
  assert.ok(ids.has('mimosa_ptp_backhaul'));
  assert.ok(ids.has('mimosa_c5c_discovery'));
  assert.ok(ids.has('ubiquiti_airos'));
  assert.ok(ids.has('radius_vouchers_designer'));
  assert.ok(ids.has('tower_map_satellite'));
  assert.ok(ids.has('ftth_olt_fat_optical'));
  assert.ok(ids.has('cisco_enterprise_guide'));
  assert.ok(ids.has('pfsense_huawei_guide'));
  assert.ok(ids.has('visual_lab_and_permissions'));
});

test('every tutorial has unabridged 10-15 detailed steps and exact flagship counts', () => {
  for (const tutorial of VIDEO_TUTORIALS_CATALOG) {
    assert.ok(
      tutorial.steps.length >= 10 && tutorial.steps.length <= 15,
      `tutorial ${tutorial.id} has ${tutorial.steps.length} steps; expected 10-15`
    );
    assert.ok(getTutorialTotalSeconds(tutorial) >= 50);
    for (const step of tutorial.steps) {
      assert.ok(step.titleAr.trim().length > 0);
      assert.ok(step.captionAr.trim().length > 0);
      assert.ok(step.durationSec > 0);
      assert.ok(step.cursorX >= 0 && step.cursorX <= 100);
      assert.ok(step.cursorY >= 0 && step.cursorY <= 100);
    }
  }
  assert.equal(getTutorialById('ismaeil_nth_lb').steps.length, 12);
  assert.equal(getTutorialById('cloud_agent_vpn_radius').steps.length, 10);
  assert.equal(getTutorialById('ubiquiti_airos').steps.length, 11);
  assert.equal(getTutorialById('mimosa_ptp_backhaul').steps.length, 11);
});

test('every non-all category has at least one matching tutorial', () => {
  for (const cat of TUTORIAL_CATEGORIES) {
    if (cat.id === 'all') continue;
    const found = filterTutorials(VIDEO_TUTORIALS_CATALOG, '', cat.id);
    assert.ok(found.length >= 1, `category ${cat.id} should have tutorials`);
  }
});

test('filterTutorials matches Arabic and English technical keywords', () => {
  const mimosa = filterTutorials(VIDEO_TUTORIALS_CATALOG, 'Mimosa', 'all');
  assert.ok(mimosa.length >= 2);
  const nth = filterTutorials(VIDEO_TUTORIALS_CATALOG, 'دمج', 'mikrotik_nth');
  assert.ok(nth.some((t) => t.id === 'ismaeil_nth_lb'));
  const none = filterTutorials(VIDEO_TUTORIALS_CATALOG, 'xyz-not-found-999', 'all');
  assert.equal(none.length, 0);
});

test('getTutorialIdForView maps every major module to a valid tutorial', () => {
  assert.equal(getTutorialIdForView('connection'), 'cloud_agent_vpn_radius');
  assert.equal(getTutorialIdForView('vpn_l2tp'), 'cloud_agent_vpn_radius');
  assert.equal(getTutorialIdForView('ismaeil_lb'), 'ismaeil_nth_lb');
  assert.equal(getTutorialIdForView('towers'), 'mimosa_ptp_backhaul');
  assert.equal(getTutorialIdForView('tower_map'), 'tower_map_satellite');
  assert.equal(getTutorialIdForView('ftth_core'), 'ftth_olt_fat_optical');
  assert.equal(getTutorialIdForView('radius_vouchers'), 'radius_vouchers_designer');
  assert.equal(getTutorialIdForView('cisco_routing'), 'cisco_enterprise_guide');
  assert.equal(getTutorialIdForView('pfsense_pro'), 'pfsense_huawei_guide');
  assert.equal(getTutorialIdForView('rbac_center'), 'visual_lab_and_permissions');
  assert.equal(
    getTutorialIdForView('mikrotik_workspace', { mikrotikTab: 'load_balancing' }),
    'ismaeil_nth_lb'
  );
  assert.ok(getTutorialById(getTutorialIdForView('noc')).steps.length >= 10);
});

test('isSafeHttpUrl rejects dangerous protocols and accepts http/https', () => {
  assert.equal(isSafeHttpUrl('https://youtube.com/watch?v=abc'), true);
  assert.equal(isSafeHttpUrl('http://example.com/video.mp4'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpUrl('not a url'), false);
  assert.equal(isSafeHttpUrl(''), false);
});

test('formatTutorialDuration formats seconds cleanly', () => {
  assert.equal(formatTutorialDuration(0), '0:00');
  assert.equal(formatTutorialDuration(65), '1:05');
  assert.equal(formatTutorialDuration(120), '2:00');
});
