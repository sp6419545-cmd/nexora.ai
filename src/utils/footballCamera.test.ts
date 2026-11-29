import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLandscapeCameraRig,
  mapLandscapeDirectionalAxes,
  shouldPromptLandscapeRotation,
} from './footballCamera';

test('computeLandscapeCameraRig places broadcast camera on -X looking at pitch horizontally', () => {
  const rig = computeLandscapeCameraRig({
    camMode: 'broadcast',
    phase: 'kickoff_ready',
    focusX: 0,
    focusZ: 0,
    elapsedTotal: 0,
  });
  assert.ok(rig.pos[0] < -20, 'camera sits on -X sideline');
  assert.ok(rig.pos[1] > 12, 'camera has elevated broadcast view');
  assert.equal(rig.pos[2], 0, 'center circle stays horizontally centered at kickoff');
  assert.equal(rig.look[2], 0);
});

test('mapLandscapeDirectionalAxes maps Right to +Z (attacking goal) and Up to +X (far sideline)', () => {
  const rightOnly = mapLandscapeDirectionalAxes({
    up: false,
    down: false,
    left: false,
    right: true,
  });
  assert.deepEqual(rightOnly, { moveX: 0, moveZ: 1 });

  const leftOnly = mapLandscapeDirectionalAxes({
    up: false,
    down: false,
    left: true,
    right: false,
  });
  assert.deepEqual(leftOnly, { moveX: 0, moveZ: -1 });

  const upOnly = mapLandscapeDirectionalAxes({
    up: true,
    down: false,
    left: false,
    right: false,
  });
  assert.deepEqual(upOnly, { moveX: 1, moveZ: 0 });

  const joyDiag = mapLandscapeDirectionalAxes({
    up: false,
    down: false,
    left: false,
    right: false,
    joyX: 0.8,
    joyY: -0.6,
  });
  assert.deepEqual(joyDiag, { moveX: 0.6, moveZ: 0.8 });
});

test('shouldPromptLandscapeRotation triggers only on portrait small-screen viewports unless bypassed', () => {
  assert.equal(shouldPromptLandscapeRotation({ viewportWidth: 390, viewportHeight: 844 }), true);
  assert.equal(shouldPromptLandscapeRotation({ viewportWidth: 844, viewportHeight: 390 }), false);
  assert.equal(shouldPromptLandscapeRotation({ viewportWidth: 1440, viewportHeight: 900 }), false);
  assert.equal(
    shouldPromptLandscapeRotation({ viewportWidth: 390, viewportHeight: 844, bypassed: true }),
    false
  );
});
