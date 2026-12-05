import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POOL_CENTER_X,
  POOL_CENTER_Y,
  SCENE_HEIGHT,
  SCENE_WIDTH,
  SMEAR_GRID_H,
  SMEAR_GRID_W,
  applyLetterSmear,
  applyPoolPointerWake,
  computePoolEnergy,
  computeSmearEnergy,
  createMilkSimulation,
  handlePoolClick,
  hasLetterMilkAt,
  isPointInPool,
  stepMilkSimulation,
} from './milkPhysics';

function createTestLetterMask(): Uint8Array {
  const mask = new Uint8Array(SMEAR_GRID_W * SMEAR_GRID_H);
  // Paint a synthetic letter block centered at (768, 450) ~200x160 px in scene coords
  for (let gy = 0; gy < SMEAR_GRID_H; gy++) {
    const sy = ((gy + 0.5) / SMEAR_GRID_H) * SCENE_HEIGHT;
    for (let gx = 0; gx < SMEAR_GRID_W; gx++) {
      const sx = ((gx + 0.5) / SMEAR_GRID_W) * SCENE_WIDTH;
      if (sx >= 668 && sx <= 868 && sy >= 370 && sy <= 530) {
        mask[gy * SMEAR_GRID_W + gx] = 255;
      }
    }
  }
  return mask;
}

test('pool hit-testing strictly isolates bottom pool from headline lettering', () => {
  assert.equal(isPointInPool(POOL_CENTER_X, POOL_CENTER_Y), true);
  assert.equal(isPointInPool(POOL_CENTER_X - 300, POOL_CENTER_Y + 10), true);

  assert.equal(isPointInPool(768, 120), false);
  assert.equal(isPointInPool(768, 450), false);
  assert.equal(isPointInPool(768, 700), false);
  assert.equal(isPointInPool(255, 830), false);
  assert.equal(isPointInPool(50, 936), false);
});

test('clicking outside pool produces zero splashes or pool energy', () => {
  const sim = createMilkSimulation(12345);
  const clickedLetter = handlePoolClick(sim, 768, 450);
  assert.equal(clickedLetter, false);
  assert.equal(sim.crowns.length, 0);
  assert.equal(sim.splashDroplets.length, 0);
  assert.equal(computePoolEnergy(sim.pool), 0);
});

test('clicking inside pool triggers crown splash, airborne droplets, and waves that settle back to rest', () => {
  const sim = createMilkSimulation(12345);
  const clickedPool = handlePoolClick(sim, POOL_CENTER_X + 80, POOL_CENTER_Y);
  assert.equal(clickedPool, true);
  assert.equal(sim.crowns.length, 1);
  assert.ok(sim.splashDroplets.length >= 6);

  const initialEnergy = computePoolEnergy(sim.pool);
  assert.ok(initialEnergy > 0.5, 'expected non-zero wave energy after pool click');

  for (let i = 0; i < 240; i++) {
    stepMilkSimulation(sim, 1 / 60);
  }
  assert.equal(sim.crowns.length, 0);
  assert.equal(sim.splashDroplets.length, 0);

  const settledEnergy = computePoolEnergy(sim.pool);
  assert.ok(Number.isFinite(settledEnergy));
  assert.ok(settledEnergy < initialEnergy * 0.25, `expected wave energy to decay, got ${settledEnergy} vs ${initialEnergy}`);
});

test('pointer wake applies smooth ripples inside pool and ignores headline', () => {
  const sim = createMilkSimulation(99);
  assert.equal(applyPoolPointerWake(sim, 768, 300, 400, 100), false);
  assert.equal(computePoolEnergy(sim.pool), 0);

  assert.equal(applyPoolPointerWake(sim, POOL_CENTER_X, POOL_CENTER_Y, 500, 20), true);
  assert.ok(computePoolEnergy(sim.pool) > 0);
});

test('staggered droplet lifecycle stretches, detaches, falls under gravity, and triggers automatic pool splashes', () => {
  const sim = createMilkSimulation(42);
  let sawFalling = false;
  let sawAutoCrown = false;

  for (let i = 0; i < 300; i++) {
    stepMilkSimulation(sim, 1 / 60);
    if (sim.drips.some((d) => d.phase === 'falling')) sawFalling = true;
    if (sim.crowns.length > 0) sawAutoCrown = true;
  }

  assert.equal(sawFalling, true, 'expected droplets to detach and fall naturally');
  assert.equal(sawAutoCrown, true, 'expected falling droplets to trigger automatic pool crown splashes');

  for (let i = 0; i < sim.pool.heights.length; i++) {
    assert.ok(Number.isFinite(sim.pool.heights[i]));
  }
});

test('rapid repeated clicks cap active crowns and droplets cleanly without unbounded growth', () => {
  const sim = createMilkSimulation(777);
  for (let i = 0; i < 30; i++) {
    handlePoolClick(sim, POOL_CENTER_X - 200 + (i % 10) * 40, POOL_CENTER_Y);
    stepMilkSimulation(sim, 1 / 60);
  }
  assert.ok(sim.crowns.length <= 14);
  assert.ok(sim.splashDroplets.length <= 72);
  assert.ok(Number.isFinite(computePoolEnergy(sim.pool)));
});

test('swiping outside liquid lettering has zero effect', () => {
  const sim = createMilkSimulation(101, createTestLetterMask());
  assert.equal(hasLetterMilkAt(sim, 120, 120), false);
  const smeared = applyLetterSmear(sim, 80, 100, 220, 140, 1 / 60);
  assert.equal(smeared, false);
  assert.equal(sim.smear.active, false);
  assert.equal(computeSmearEnergy(sim.smear), 0);
  assert.equal(sim.smearDroplets.length, 0);
});

test('slow swipe gently pushes milk locally while unaffected areas remain intact', () => {
  const sim = createMilkSimulation(202, createTestLetterMask());
  // Slow drag right inside the letter block (speed ~300 px/s)
  const smeared = applyLetterSmear(sim, 760, 450, 770, 450, 1 / 30);
  assert.equal(smeared, true);
  assert.equal(sim.smear.active, true);
  assert.ok(computeSmearEnergy(sim.smear) > 0);
  // Slow swipe should NOT spray separated droplets
  assert.equal(sim.smearDroplets.length, 0);

  // Far corner cell must remain completely untouched
  const farIdx = 10 * SMEAR_GRID_W + 10;
  assert.equal(sim.smear.dispX[farIdx], 0);
  assert.equal(sim.smear.dispY[farIdx], 0);
});

test('fast swipe stretches further, redirects on turn, sheds droplets, and splashes into pool', () => {
  const sim = createMilkSimulation(303, createTestLetterMask());
  // Fast horizontal swipe (dist = 70 in 16ms -> ~4200 px/s)
  const touched = applyLetterSmear(sim, 700, 450, 770, 450, 1 / 60);
  assert.equal(touched, true);
  assert.ok(sim.smearDroplets.length >= 1, 'expected fast swipe to shed droplets');
  assert.ok(sim.smearStreaks.length >= 1, 'expected fast swipe to create smear streaks');

  // Force a large falling smeared droplet over the pool to verify pool impact splash
  sim.smearDroplets.push({
    x: POOL_CENTER_X,
    y: 880,
    vx: 0,
    vy: 260,
    radius: 7.5,
    age: 0,
    mode: 'falling',
    maxSlideAge: 1,
  });

  // Redirect swipe sharply downward
  applyLetterSmear(sim, 770, 450, 770, 510, 1 / 60);
  const centerIdx = Math.floor((480 / SCENE_HEIGHT) * SMEAR_GRID_H) * SMEAR_GRID_W +
    Math.floor((770 / SCENE_WIDTH) * SMEAR_GRID_W);
  assert.ok(sim.smear.velY[centerIdx] > 0, 'expected downward velocity after direction change');

  // Step 0.4s -> falling smeared droplet hits pool and triggers a crown splash
  let hitPoolCrown = false;
  for (let i = 0; i < 30; i++) {
    stepMilkSimulation(sim, 1 / 60);
    if (sim.crowns.length > 0) hitPoolCrown = true;
  }
  assert.equal(hitPoolCrown, true, 'expected shed smear droplet to create pool splash');
});

test('automatic restoration flows displaced milk smoothly back to zero without elastic bouncing', () => {
  const sim = createMilkSimulation(404, createTestLetterMask());
  applyLetterSmear(sim, 720, 450, 810, 450, 1 / 60);
  const peakEnergy = computeSmearEnergy(sim.smear);
  assert.ok(peakEnergy > 10);

  const sampleIdx = Math.floor((450 / SCENE_HEIGHT) * SMEAR_GRID_H) * SMEAR_GRID_W +
    Math.floor((780 / SCENE_WIDTH) * SMEAR_GRID_W);
  const initialSign = Math.sign(sim.smear.dispX[sampleIdx]);
  assert.equal(initialSign, 1);

  // Step 6 seconds -> milk restores monotonically (never flips negative / bounces elastically)
  for (let i = 0; i < 360; i++) {
    stepMilkSimulation(sim, 1 / 60);
    if (initialSign > 0) {
      assert.ok(
        sim.smear.dispX[sampleIdx] >= -0.05,
        `expected overdamped restoration without negative bounce, got ${sim.smear.dispX[sampleIdx]}`
      );
    }
  }

  const finalEnergy = computeSmearEnergy(sim.smear);
  assert.ok(finalEnergy < 1.0, `expected near-complete restoration, got energy ${finalEnergy}`);
  assert.equal(sim.smear.active, false);
});
