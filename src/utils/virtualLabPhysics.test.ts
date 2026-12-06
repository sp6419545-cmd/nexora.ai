import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateMotionDynamics,
  createInitialMotionState,
  getBohrAtomStructure,
  stepMotionSimulation,
} from './virtualLabPhysics.ts';

describe('virtualLabPhysics', () => {
  it('computes accurate Bohr shells and nucleons for Hydrogen, Carbon, Sodium, and Calcium', () => {
    const h = getBohrAtomStructure(1, 1.008);
    assert.equal(h.protons, 1);
    assert.equal(h.neutrons, 0);
    assert.equal(h.electrons, 1);
    assert.equal(h.shellNotation, '1');
    assert.equal(h.valenceElectrons, 1);

    const c = getBohrAtomStructure(6, 12.011);
    assert.equal(c.protons, 6);
    assert.equal(c.neutrons, 6);
    assert.equal(c.shellNotation, '2, 4');
    assert.equal(c.valenceElectrons, 4);

    const na = getBohrAtomStructure(11, 22.99);
    assert.equal(na.protons, 11);
    assert.equal(na.neutrons, 12);
    assert.equal(na.shellNotation, '2, 8, 1');
    assert.equal(na.shells.map((s) => s.label).join(''), 'KLM');

    const ca = getBohrAtomStructure(20, 40.078);
    assert.equal(ca.protons, 20);
    assert.equal(ca.neutrons, 20);
    assert.equal(ca.shellNotation, '2, 8, 8, 2');
    assert.equal(ca.valenceElectrons, 2);
  });

  it('keeps body stationary in static equilibrium when applied force does not exceed friction', () => {
    const dyn = calculateMotionDynamics({
      massKg: 10,
      appliedForceN: 20,
      frictionCoeff: 0.3, // max friction = 0.3 * 98 = 29.4 N
      gravity: 9.8,
    });
    assert.equal(dyn.normalForceN, 98);
    assert.equal(dyn.maxFrictionN, 29.4);
    assert.equal(dyn.netForceN, 0);
    assert.equal(dyn.accelerationMs2, 0);
    assert.equal(dyn.status, 'static_equilibrium');
  });

  it('accelerates accurately via F_net = F_applied - mu*m*g and integrates kinematics', () => {
    const params = {
      massKg: 10,
      appliedForceN: 50,
      frictionCoeff: 0.2, // f = 0.2 * 98 = 19.6 N -> F_net = 30.4 N -> a = 3.04 m/s^2
      gravity: 9.8,
    };
    let state = createInitialMotionState(params);
    assert.equal(state.netForceN, 30.4);
    assert.equal(state.accelerationMs2, 3.04);
    assert.equal(state.status, 'accelerating');

    for (let i = 0; i < 20; i++) {
      state = stepMotionSimulation(state, params, 0.05);
    }
    // After 1.0 s: v ~= 3.04 m/s, x ~= 1.52 m
    assert.ok(Math.abs(state.timeS - 1.0) < 0.05);
    assert.ok(Math.abs(state.velocityMs - 3.04) < 0.1);
    assert.ok(Math.abs(state.positionM - 1.52) < 0.1);
    assert.ok(state.kineticEnergyJ > 40);
  });

  it('decelerates and stops cleanly without reversing when applied force drops to zero', () => {
    const drive = { massKg: 5, appliedForceN: 40, frictionCoeff: 0.2, gravity: 9.8 };
    let state = createInitialMotionState(drive);
    for (let i = 0; i < 10; i++) {
      state = stepMotionSimulation(state, drive, 0.05);
    }
    assert.ok(state.velocityMs > 2);

    const coast = { massKg: 5, appliedForceN: 0, frictionCoeff: 0.5, gravity: 9.8 };
    for (let i = 0; i < 60; i++) {
      state = stepMotionSimulation(state, coast, 0.05);
    }
    assert.equal(state.velocityMs, 0);
    assert.equal(state.status, 'static_equilibrium');
  });
});
