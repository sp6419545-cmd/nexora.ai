import test from 'node:test';
import assert from 'node:assert/strict';
import {
  simulatePhotosynthesis,
  simulateRespiration,
  calculatePunnettCross,
  ORGAN_DIAGRAMS,
} from './bioLabEngine.ts';

test('simulatePhotosynthesis detects light limiting factor and peak conditions', () => {
  const dark = simulatePhotosynthesis({
    lightIntensityPct: 0,
    co2Ppm: 450,
    temperatureC: 28,
    waterAvailabilityPct: 80,
  });
  assert.equal(dark.ratePct, 0);
  assert.equal(dark.limitingFactor, 'Light');

  const peak = simulatePhotosynthesis({
    lightIntensityPct: 85,
    co2Ppm: 900,
    temperatureC: 30,
    waterAvailabilityPct: 90,
  });
  assert.ok(peak.ratePct >= 90, `Expected high yield, got ${peak.ratePct}`);
  assert.equal(peak.limitingFactor, 'Optimal Balance');

  const overheated = simulatePhotosynthesis({
    lightIntensityPct: 85,
    co2Ppm: 900,
    temperatureC: 48,
    waterAvailabilityPct: 90,
  });
  assert.equal(overheated.ratePct, 0);
  assert.match(overheated.statusLabel, /Denaturation/i);
});

test('simulateRespiration contrasts aerobic vs anaerobic ATP yield', () => {
  const resting = simulateRespiration({
    glucoseUnits: 2,
    oxygenAvailablePct: 95,
    exerciseLoadPct: 20,
  });
  assert.equal(resting.aerobicSharePct, 100);
  assert.equal(resting.totalAtpMolecules, 76);
  assert.equal(resting.pathwayLabel, 'Aerobic Respiration');

  const sprint = simulateRespiration({
    glucoseUnits: 3,
    oxygenAvailablePct: 0,
    exerciseLoadPct: 95,
  });
  assert.equal(sprint.aerobicSharePct, 0);
  assert.equal(sprint.anaerobicSharePct, 100);
  assert.equal(sprint.totalAtpMolecules, 6);
  assert.equal(sprint.pathwayLabel, 'Anaerobic Fermentation');
  assert.ok(sprint.lacticAcidUnits > 0);
});

test('calculatePunnettCross computes exact monohybrid 3:1 and dihybrid 16-cell grids', () => {
  const mono = calculatePunnettCross('Tt', 'Tt', 'Tall', 'Dwarf');
  assert.equal(mono.mode, 'monohybrid');
  assert.equal(mono.dominantCount, 3);
  assert.equal(mono.recessiveCount, 1);
  assert.equal(mono.grid.flat().length, 4);

  const dihybrid = calculatePunnettCross('RrYy', 'RrYy');
  assert.equal(dihybrid.mode, 'dihybrid');
  assert.equal(dihybrid.grid.flat().length, 16);
  const topPheno = dihybrid.phenotypeCounts[0];
  assert.equal(topPheno.count, 9);
});

test('ORGAN_DIAGRAMS provides all 8 required biology diagrams with labeled hotspots', () => {
  const ids = ORGAN_DIAGRAMS.map((d) => d.id);
  const required = [
    'heart',
    'digestive',
    'lungs',
    'brain',
    'nervous',
    'plant_cell',
    'animal_cell',
    'blood_cells',
  ] as const;

  for (const id of required) {
    assert.ok(ids.includes(id), `Missing diagram: ${id}`);
    const diagram = ORGAN_DIAGRAMS.find((d) => d.id === id)!;
    assert.ok(diagram.hotspots.length >= 5, `Diagram ${id} should have at least 5 labeled hotspots`);
    for (const spot of diagram.hotspots) {
      assert.ok(spot.label.trim().length > 0 && spot.description.trim().length > 0);
      assert.ok(spot.x >= 0 && spot.x <= 100 && spot.y >= 0 && spot.y <= 100);
    }
  }
});
