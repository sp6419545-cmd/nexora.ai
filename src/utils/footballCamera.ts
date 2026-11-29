import type { FootballCameraMode, FootballMatchPhase } from './footballEngine';

export interface LandscapeCameraRig {
  pos: [number, number, number];
  look: [number, number, number];
}

export function clampAxis(v: number): number {
  return Math.max(-1, Math.min(1, v));
}

/**
 * Computes camera position and look-at target for horizontal 16:9 side broadcast view.
 * Camera is anchored on the -X touchline side looking toward +X:
 *  - Screen LEFT  = -Z (Team A goal)
 *  - Screen RIGHT = +Z (Team B goal)
 *  - Screen UP    = +X (Far touchline)
 *  - Screen DOWN  = -X (Near touchline)
 */
export function computeLandscapeCameraRig(params: {
  camMode: FootballCameraMode;
  phase: FootballMatchPhase;
  focusX: number;
  focusZ: number;
  elapsedTotal: number;
  scorer?: { x: number; z: number } | null;
  pitchLength?: number;
  pitchWidth?: number;
}): LandscapeCameraRig {
  const { camMode, phase, focusX, focusZ, elapsedTotal, scorer, pitchLength } = params;
  const pitchScale = pitchLength ? Math.max(0.92, Math.min(1.52, pitchLength / 50)) : 1;

  if (phase === 'goal_celebration' && scorer) {
    const orbitAngle = elapsedTotal * 1.3;
    return {
      pos: [scorer.x + Math.cos(orbitAngle) * 5.6, 3.3, scorer.z + Math.sin(orbitAngle) * 5.6],
      look: [scorer.x, 1.15, scorer.z],
    };
  }

  if (camMode === 'action') {
    return {
      pos: [-16.2 * pitchScale + focusX * 0.35, 9.8 * pitchScale, focusZ * 0.72],
      look: [focusX * 0.42, 0.55, focusZ * 0.78],
    };
  }

  if (camMode === 'dynamic') {
    return {
      pos: [-20.5 * pitchScale + focusX * 0.25, 12.2 * pitchScale, focusZ * 0.56 - 4.2],
      look: [focusX * 0.32, 0.45, focusZ * 0.62],
    };
  }

  // Default Horizontal Broadcast Camera (center circle dead-center, full width visible)
  return {
    pos: [-24.4 * pitchScale + focusX * 0.22, 14.8 * pitchScale, focusZ * 0.36],
    look: [focusX * 0.24, 0.35, focusZ * 0.38],
  };
}

/**
 * Maps screen-space keyboard + virtual joystick inputs to world (X, Z) axes
 * matching the -X -> +X landscape camera orientation.
 */
export function mapLandscapeDirectionalAxes(input: {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  joyX?: number;
  joyY?: number;
}): { moveX: number; moveZ: number } {
  const kbX = (input.up ? 1 : 0) - (input.down ? 1 : 0);
  const kbZ = (input.right ? 1 : 0) - (input.left ? 1 : 0);

  return {
    moveX: clampAxis(kbX - (input.joyY ?? 0)),
    moveZ: clampAxis(kbZ + (input.joyX ?? 0)),
  };
}

export function shouldPromptLandscapeRotation(params: {
  viewportWidth: number;
  viewportHeight: number;
  bypassed?: boolean;
}): boolean {
  if (params.bypassed) return false;
  return params.viewportWidth < 768 && params.viewportHeight > params.viewportWidth;
}
