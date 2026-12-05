export const SCENE_WIDTH = 1536;
export const SCENE_HEIGHT = 1024;

export const POOL_CENTER_X = 768;
export const POOL_CENTER_Y = 936;
export const POOL_RADIUS_X = 612;
export const POOL_RADIUS_Y = 52;

export const WAVE_GRID_W = 200;
export const WAVE_GRID_H = 50;

export const SMEAR_GRID_W = 192;
export const SMEAR_GRID_H = 128;

export const GRAVITY = 1180; // logical px/s^2
export const GLASS_GRAVITY = 380; // slower viscous slide on glass before full detachment

export type DripPhase = 'cooldown' | 'gathering' | 'stretching' | 'falling';

export interface DripAnchorConfig {
  id: string;
  x: number;
  y: number;
  radius: number;
  maxStretch: number;
  /** Y coordinate where the falling droplet lands (letter below or pool surface). */
  targetY: number;
  /** 'pool' triggers crown splashes & ripples; 'letter' softly merges into the letter below. */
  targetType: 'pool' | 'letter';
  baseCooldown: number;
  gatherDuration: number;
  stretchDuration: number;
  initialPhase: DripPhase;
  initialProgress: number;
}

export interface DripState {
  config: DripAnchorConfig;
  phase: DripPhase;
  timer: number;
  duration: number;
  /** Normalized progress [0..1] within current phase */
  progress: number;
  /** Current falling droplet position & velocity (valid when phase === 'falling') */
  dropX: number;
  dropY: number;
  dropVy: number;
  /** Damped surface-tension wobble amplitude after pinch-off */
  wobblePhase: number;
  wobbleAmp: number;
  /** Root meniscus rebound after droplet detachment */
  reboundTimer: number;
  /** Seeded PRNG state for organic non-repetitive timing */
  rngState: number;
}

export interface CrownSplash {
  id: number;
  x: number;
  y: number;
  intensity: number;
  age: number;
  duration: number;
  cuspCount: number;
  seed: number;
  /** Per-cusp normalized height & angle jitter */
  cuspOffsets: number[];
}

export interface SplashDroplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  targetY: number;
  age: number;
  alpha: number;
  isPoolBounce: boolean;
}

export interface LetterAbsorptionPulse {
  x: number;
  y: number;
  radius: number;
  age: number;
  duration: number;
}

export interface WavePoolState {
  width: number;
  height: number;
  heights: Float32Array;
  velocities: Float32Array;
  tempLaplacian: Float32Array;
}

export interface SmearedDroplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  age: number;
  /** 'sliding' clings slightly to glass under viscous drag; 'falling' drops straight to the pool */
  mode: 'sliding' | 'falling';
  maxSlideAge: number;
}

export interface SmearStreak {
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  radius: number;
  age: number;
  duration: number;
}

export interface SmearGridState {
  width: number;
  height: number;
  /** Precomputed letter opacity mask [0..255] sampled from the sculpted typography */
  letterMask: Uint8Array;
  /** Displacement field (logical scene px) of displaced milk */
  dispX: Float32Array;
  dispY: Float32Array;
  /** Velocity of displaced milk (logical scene px/s) */
  velX: Float32Array;
  velY: Float32Array;
  /** Wet finger wake / furrow intensity [0..1] */
  wake: Float32Array;
  /** Seconds since last smear contact (allows brief viscous settle before restoration ramps up) */
  idleTime: number;
  /** Whether any region is currently deformed or restoring */
  active: boolean;
  /** Dirty bounding box in grid coordinates to keep rendering localized */
  dirtyMinX: number;
  dirtyMaxX: number;
  dirtyMinY: number;
  dirtyMaxY: number;
}

export interface MilkSimulationState {
  time: number;
  drips: DripState[];
  pool: WavePoolState;
  smear: SmearGridState;
  smearDroplets: SmearedDroplet[];
  smearStreaks: SmearStreak[];
  crowns: CrownSplash[];
  splashDroplets: SplashDroplet[];
  absorptions: LetterAbsorptionPulse[];
  nextCrownId: number;
  rngState: number;
}

export const DRIP_ANCHORS: DripAnchorConfig[] = [
  // Upper row: "Useful software." + top swash -> cascade onto "Built"
  {
    id: 'useful-u',
    x: 335,
    y: 226,
    radius: 13.5,
    maxStretch: 46,
    targetY: 406,
    targetType: 'letter',
    baseCooldown: 2.8,
    gatherDuration: 1.9,
    stretchDuration: 1.25,
    initialPhase: 'stretching',
    initialProgress: 0.42,
  },
  {
    id: 'swash-mid',
    x: 717,
    y: 197,
    radius: 9.5,
    maxStretch: 34,
    targetY: 326,
    targetType: 'letter',
    baseCooldown: 3.9,
    gatherDuration: 1.7,
    stretchDuration: 1.1,
    initialPhase: 'gathering',
    initialProgress: 0.65,
  },
  {
    id: 'swash-right',
    x: 1213,
    y: 251,
    radius: 11.0,
    maxStretch: 40,
    targetY: 418,
    targetType: 'letter',
    baseCooldown: 3.4,
    gatherDuration: 1.85,
    stretchDuration: 1.2,
    initialPhase: 'cooldown',
    initialProgress: 0.35,
  },

  // Middle row: "Built" -> cascade onto "differently."
  {
    id: 'built-b-top',
    x: 418,
    y: 327,
    radius: 8.5,
    maxStretch: 28,
    targetY: 408,
    targetType: 'letter',
    baseCooldown: 4.4,
    gatherDuration: 1.6,
    stretchDuration: 1.0,
    initialPhase: 'cooldown',
    initialProgress: 0.55,
  },
  {
    id: 'built-b-left',
    x: 261,
    y: 554,
    radius: 12.0,
    maxStretch: 42,
    targetY: 652,
    targetType: 'letter',
    baseCooldown: 3.1,
    gatherDuration: 1.8,
    stretchDuration: 1.15,
    initialPhase: 'gathering',
    initialProgress: 0.82,
  },
  {
    id: 'built-u',
    x: 812,
    y: 522,
    radius: 10.5,
    maxStretch: 36,
    targetY: 600,
    targetType: 'letter',
    baseCooldown: 3.6,
    gatherDuration: 1.75,
    stretchDuration: 1.15,
    initialPhase: 'stretching',
    initialProgress: 0.18,
  },
  {
    id: 'built-i',
    x: 968,
    y: 524,
    radius: 10.0,
    maxStretch: 34,
    targetY: 610,
    targetType: 'letter',
    baseCooldown: 4.1,
    gatherDuration: 1.65,
    stretchDuration: 1.1,
    initialPhase: 'cooldown',
    initialProgress: 0.2,
  },
  {
    id: 'built-t-right',
    x: 1255,
    y: 526,
    radius: 10.5,
    maxStretch: 38,
    targetY: 620,
    targetType: 'letter',
    baseCooldown: 3.3,
    gatherDuration: 1.8,
    stretchDuration: 1.2,
    initialPhase: 'gathering',
    initialProgress: 0.45,
  },

  // Bottom row: "differently." -> fall directly into the interactive milk pool
  {
    id: 'diff-d-left',
    x: 255,
    y: 836,
    radius: 13.0,
    maxStretch: 44,
    targetY: 932,
    targetType: 'pool',
    baseCooldown: 2.5,
    gatherDuration: 1.75,
    stretchDuration: 1.2,
    initialPhase: 'stretching',
    initialProgress: 0.58,
  },
  {
    id: 'diff-f-tip',
    x: 505,
    y: 834,
    radius: 10.5,
    maxStretch: 36,
    targetY: 936,
    targetType: 'pool',
    baseCooldown: 3.2,
    gatherDuration: 1.7,
    stretchDuration: 1.15,
    initialPhase: 'cooldown',
    initialProgress: 0.65,
  },
  {
    id: 'diff-e-center',
    x: 733,
    y: 744,
    radius: 10.5,
    maxStretch: 24,
    targetY: 806,
    targetType: 'letter',
    baseCooldown: 2.3,
    gatherDuration: 1.5,
    stretchDuration: 1.05,
    initialPhase: 'stretching',
    initialProgress: 0.78,
  },
  {
    id: 'diff-r-e',
    x: 895,
    y: 736,
    radius: 9.5,
    maxStretch: 22,
    targetY: 804,
    targetType: 'letter',
    baseCooldown: 3.4,
    gatherDuration: 1.6,
    stretchDuration: 1.05,
    initialPhase: 'gathering',
    initialProgress: 0.68,
  },
  {
    id: 'techinnlabs-left',
    x: 696,
    y: 851,
    radius: 7.5,
    maxStretch: 26,
    targetY: 940,
    targetType: 'pool',
    baseCooldown: 2.6,
    gatherDuration: 1.55,
    stretchDuration: 1.0,
    initialPhase: 'gathering',
    initialProgress: 0.48,
  },
  {
    id: 'techinnlabs-right',
    x: 842,
    y: 851,
    radius: 8.0,
    maxStretch: 28,
    targetY: 940,
    targetType: 'pool',
    baseCooldown: 3.1,
    gatherDuration: 1.65,
    stretchDuration: 1.05,
    initialPhase: 'cooldown',
    initialProgress: 0.25,
  },
  {
    id: 'diff-y-swash',
    x: 1085,
    y: 740,
    radius: 9.5,
    maxStretch: 30,
    targetY: 794,
    targetType: 'letter',
    baseCooldown: 4.0,
    gatherDuration: 1.6,
    stretchDuration: 1.05,
    initialPhase: 'cooldown',
    initialProgress: 0.4,
  },
  {
    id: 'diff-y-right',
    x: 1205,
    y: 856,
    radius: 13.0,
    maxStretch: 44,
    targetY: 932,
    targetType: 'pool',
    baseCooldown: 2.7,
    gatherDuration: 1.85,
    stretchDuration: 1.25,
    initialPhase: 'gathering',
    initialProgress: 0.3,
  },
];

export function nextRandom(state: number): { value: number; nextState: number } {
  // Deterministic Mulberry32 step
  let t = (state + 0x6d2b79f5) | 0;
  let r = Math.imul(t ^ (t >>> 15), 1 | t);
  r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
  const value = ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  return { value, nextState: t };
}

export function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Checks whether a point in logical scene coordinates [0..1536, 0..1024]
 * lies within the elliptical interactive milk pool at the bottom.
 */
export function isPointInPool(x: number, y: number, paddingScale = 1.0): boolean {
  const dx = (x - POOL_CENTER_X) / (POOL_RADIUS_X * paddingScale);
  const dy = (y - POOL_CENTER_Y) / (POOL_RADIUS_Y * paddingScale);
  return dx * dx + dy * dy <= 1.0;
}

/**
 * Maps a point in logical scene coordinates to normalized pool grid coordinates [0..width, 0..height].
 */
export function sceneToPoolGrid(
  x: number,
  y: number,
  gridW = WAVE_GRID_W,
  gridH = WAVE_GRID_H
): { gx: number; gy: number } {
  const u = (x - (POOL_CENTER_X - POOL_RADIUS_X)) / (POOL_RADIUS_X * 2);
  const v = (y - (POOL_CENTER_Y - POOL_RADIUS_Y)) / (POOL_RADIUS_Y * 2);
  return {
    gx: clamp(u, 0, 1) * (gridW - 1),
    gy: clamp(v, 0, 1) * (gridH - 1),
  };
}

/**
 * Maps an X coordinate on the pool to a perspective landing Y coordinate inside the ellipse.
 */
export function getPoolImpactY(x: number): number {
  const nx = clamp((x - POOL_CENTER_X) / POOL_RADIUS_X, -0.92, 0.92);
  // Subtle perspective arc so central impacts sit slightly lower/deeper than outer wings
  const curve = Math.sqrt(Math.max(0, 1 - nx * nx));
  return POOL_CENTER_Y - 6 + curve * 10;
}

export function createWavePool(width = WAVE_GRID_W, height = WAVE_GRID_H): WavePoolState {
  const size = width * height;
  return {
    width,
    height,
    heights: new Float32Array(size),
    velocities: new Float32Array(size),
    tempLaplacian: new Float32Array(size),
  };
}

export function createSmearGrid(
  width = SMEAR_GRID_W,
  height = SMEAR_GRID_H,
  initialMask?: Uint8Array
): SmearGridState {
  const size = width * height;
  const letterMask = new Uint8Array(size);
  if (initialMask && initialMask.length === size) {
    letterMask.set(initialMask);
  }
  return {
    width,
    height,
    letterMask,
    dispX: new Float32Array(size),
    dispY: new Float32Array(size),
    velX: new Float32Array(size),
    velY: new Float32Array(size),
    wake: new Float32Array(size),
    idleTime: 0,
    active: false,
    dirtyMinX: width - 1,
    dirtyMaxX: 0,
    dirtyMinY: height - 1,
    dirtyMaxY: 0,
  };
}

/**
 * Samples a full-resolution RGBA alpha buffer into the coarse smear letter mask.
 */
export function populateSmearMaskFromRgba(
  smear: SmearGridState,
  rgba: Uint8ClampedArray | Uint8Array,
  srcWidth: number,
  srcHeight: number
): void {
  const { width: gw, height: gh, letterMask } = smear;
  for (let gy = 0; gy < gh; gy++) {
    const sy = Math.min(srcHeight - 1, Math.round(((gy + 0.5) / gh) * srcHeight));
    for (let gx = 0; gx < gw; gx++) {
      const sx = Math.min(srcWidth - 1, Math.round(((gx + 0.5) / gw) * srcWidth));
      letterMask[gy * gw + gx] = rgba[(sy * srcWidth + sx) * 4 + 3];
    }
  }
}

/**
 * Checks whether there is wet milk (either original lettering or already-displaced milk)
 * near a logical scene coordinate (x, y). Used to restrict smearing strictly to the lettering.
 */
export function hasLetterMilkAt(
  sim: MilkSimulationState,
  x: number,
  y: number,
  searchRadiusPx = 38
): boolean {
  const { smear } = sim;
  if (x < 0 || x > SCENE_WIDTH || y < 0 || y > SCENE_HEIGHT) return false;
  if (isPointInPool(x, y, 1.02)) return false;

  const gxCenter = (x / SCENE_WIDTH) * smear.width;
  const gyCenter = (y / SCENE_HEIGHT) * smear.height;
  const rx = Math.ceil((searchRadiusPx / SCENE_WIDTH) * smear.width);
  const ry = Math.ceil((searchRadiusPx / SCENE_HEIGHT) * smear.height);

  const minX = Math.max(0, Math.floor(gxCenter - rx));
  const maxX = Math.min(smear.width - 1, Math.ceil(gxCenter + rx));
  const minY = Math.max(0, Math.floor(gyCenter - ry));
  const maxY = Math.min(smear.height - 1, Math.ceil(gyCenter + ry));

  for (let gy = minY; gy <= maxY; gy++) {
    const dy = ((gy + 0.5) / smear.height) * SCENE_HEIGHT - y;
    for (let gx = minX; gx <= maxX; gx++) {
      const dx = ((gx + 0.5) / smear.width) * SCENE_WIDTH - x;
      if (dx * dx + dy * dy <= searchRadiusPx * searchRadiusPx) {
        const idx = gy * smear.width + gx;
        if (smear.letterMask[idx] > 32 || smear.wake[idx] > 0.08) {
          return true;
        }
      }
    }
  }
  return false;
}

export function createMilkSimulation(seed = 20261205, letterMask?: Uint8Array): MilkSimulationState {
  let rng = seed | 0;
  const drips: DripState[] = DRIP_ANCHORS.map((config, idx) => {
    const r = nextRandom(rng + idx * 9973);
    rng = r.nextState;
    let duration = config.baseCooldown;
    if (config.initialPhase === 'gathering') duration = config.gatherDuration;
    else if (config.initialPhase === 'stretching') duration = config.stretchDuration;
    const progress = clamp(config.initialProgress, 0, 0.98);
    return {
      config,
      phase: config.initialPhase,
      timer: progress * duration,
      duration,
      progress,
      dropX: config.x,
      dropY: config.y,
      dropVy: 0,
      wobblePhase: 0,
      wobbleAmp: 0,
      reboundTimer: 1.0,
      rngState: (seed + (idx + 1) * 7919) | 0,
    };
  });

  return {
    time: 0,
    drips,
    pool: createWavePool(),
    smear: createSmearGrid(SMEAR_GRID_W, SMEAR_GRID_H, letterMask),
    smearDroplets: [],
    smearStreaks: [],
    crowns: [],
    splashDroplets: [],
    absorptions: [],
    nextCrownId: 1,
    rngState: rng,
  };
}

/**
 * Injects a smooth Gaussian wave impulse into the shallow-water pool heightfield.
 */
export function injectWaveImpulse(
  pool: WavePoolState,
  sceneX: number,
  sceneY: number,
  strength: number,
  radiusPx = 28
): void {
  const { gx, gy } = sceneToPoolGrid(sceneX, sceneY, pool.width, pool.height);
  const rx = (radiusPx / (POOL_RADIUS_X * 2)) * pool.width;
  const ry = ((radiusPx * 0.42) / (POOL_RADIUS_Y * 2)) * pool.height;
  const rGridX = Math.max(2, Math.ceil(rx * 2.2));
  const rGridY = Math.max(2, Math.ceil(ry * 2.2));

  const minX = Math.max(1, Math.floor(gx - rGridX));
  const maxX = Math.min(pool.width - 2, Math.ceil(gx + rGridX));
  const minY = Math.max(1, Math.floor(gy - rGridY));
  const maxY = Math.min(pool.height - 2, Math.ceil(gy + rGridY));

  const invRx2 = 1 / Math.max(0.5, rx * rx);
  const invRy2 = 1 / Math.max(0.5, ry * ry);

  for (let y = minY; y <= maxY; y++) {
    const dy = y - gy;
    for (let x = minX; x <= maxX; x++) {
      const dx = x - gx;
      const d2 = dx * dx * invRx2 + dy * dy * invRy2;
      if (d2 < 4.5) {
        const idx = y * pool.width + x;
        // Negative center depression + slight surrounding ridge push (Mexican hat / Gaussian impulse)
        const falloff = Math.exp(-d2 * 1.15);
        pool.velocities[idx] += strength * (1 - 1.35 * d2) * falloff;
        pool.heights[idx] = clamp(pool.heights[idx] - strength * 0.014 * falloff, -2.5, 2.5);
      }
    }
  }
}

/**
 * Advances the 2D shallow-water wave heightfield with viscous milk damping
 * and elliptical boundary attenuation.
 */
export function stepWaveField(pool: WavePoolState, dt: number): void {
  const clampedDt = clamp(dt, 0, 0.05);
  if (clampedDt <= 0) return;

  const { width: w, height: h, heights, velocities, tempLaplacian } = pool;
  const substeps = clampedDt > 0.028 ? 2 : 1;
  const subDt = clampedDt / substeps;

  // Anisotropic wave speed tuned to elliptical perspective projection (wider X vs compressed Y)
  const waveSpeedX = 24.0;
  const waveSpeedY = 14.0;
  const velDamping = Math.exp(-2.2 * subDt);
  const heightDamping = Math.exp(-0.95 * subDt);

  const halfW = (w - 1) * 0.5;
  const halfH = (h - 1) * 0.5;

  for (let s = 0; s < substeps; s++) {
    for (let y = 1; y < h - 1; y++) {
      const ny = (y - halfH) / halfH;
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const nx = (x - halfW) / halfW;
        const r2 = nx * nx + ny * ny;
        if (r2 >= 1.0) {
          tempLaplacian[row + x] = 0;
          continue;
        }
        const i = row + x;
        const center = heights[i];
        const lapX = heights[i - 1] + heights[i + 1] - 2 * center;
        const lapY = heights[i - w] + heights[i + w] - 2 * center;
        tempLaplacian[i] = waveSpeedX * lapX + waveSpeedY * lapY;
      }
    }

    for (let y = 1; y < h - 1; y++) {
      const ny = (y - halfH) / halfH;
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const nx = (x - halfW) / halfW;
        const r2 = nx * nx + ny * ny;
        const i = row + x;
        if (r2 >= 0.96) {
          heights[i] = 0;
          velocities[i] = 0;
          continue;
        }
        const rimDamp = r2 > 0.72 ? 1 - ((r2 - 0.72) / 0.24) * 0.22 : 1.0;
        let v = (velocities[i] + tempLaplacian[i] * subDt * 18.0) * velDamping * rimDamp;
        let nh = (heights[i] + v * subDt) * heightDamping * rimDamp;
        v = clamp(v, -12, 12);
        nh = clamp(nh, -2.5, 2.5);
        velocities[i] = v;
        heights[i] = nh;
      }
    }
  }
}

/**
 * Triggers a realistic milk splash (crown + airborne droplets + expanding waves)
 * at a given point inside the milk pool.
 */
export function triggerPoolSplash(
  sim: MilkSimulationState,
  x: number,
  y: number,
  intensity = 1.0
): void {
  const clampedX = clamp(x, POOL_CENTER_X - POOL_RADIUS_X * 0.92, POOL_CENTER_X + POOL_RADIUS_X * 0.92);
  const clampedY = clamp(y, POOL_CENTER_Y - POOL_RADIUS_Y * 0.85, POOL_CENTER_Y + POOL_RADIUS_Y * 0.85);
  const clampedIntensity = clamp(intensity, 0.25, 1.35);

  // 1. Inject expanding wave ripple into shallow-water simulation
  injectWaveImpulse(
    sim.pool,
    clampedX,
    clampedY,
    -5.2 * clampedIntensity,
    24 + clampedIntensity * 14
  );

  // 2. Create sculpted crown splash
  const cuspCount = clampedIntensity > 0.75 ? 10 : 7;
  const cuspOffsets: number[] = [];
  for (let i = 0; i < cuspCount; i++) {
    const r = nextRandom(sim.rngState);
    sim.rngState = r.nextState;
    cuspOffsets.push(0.72 + r.value * 0.56);
  }

  if (sim.crowns.length >= 14) {
    sim.crowns.shift();
  }
  sim.crowns.push({
    id: sim.nextCrownId++,
    x: clampedX,
    y: clampedY,
    intensity: clampedIntensity,
    age: 0,
    duration: 0.5 + clampedIntensity * 0.18,
    cuspCount,
    seed: sim.rngState,
    cuspOffsets,
  });

  // 3. Spawn airborne secondary droplets arcing outward under gravity
  const dropCount = clampedIntensity > 0.75 ? 9 : 4;
  for (let i = 0; i < dropCount; i++) {
    if (sim.splashDroplets.length >= 72) {
      sim.splashDroplets.shift();
    }
    const rAngle = nextRandom(sim.rngState);
    sim.rngState = rAngle.nextState;
    const rSpeed = nextRandom(sim.rngState);
    sim.rngState = rSpeed.nextState;
    const rSize = nextRandom(sim.rngState);
    sim.rngState = rSize.nextState;

    const spreadAngle = ((i / Math.max(1, dropCount - 1)) - 0.5) * 1.45 + (rAngle.value - 0.5) * 0.35;
    const upwardSpeed = (165 + rSpeed.value * 165) * (0.65 + clampedIntensity * 0.45);
    const vx = Math.sin(spreadAngle) * (85 + rSpeed.value * 120) * (0.65 + clampedIntensity * 0.4);
    const vy = -Math.cos(spreadAngle * 0.45) * upwardSpeed;
    const targetY = clamp(
      clampedY + (rAngle.value - 0.4) * 16,
      POOL_CENTER_Y - POOL_RADIUS_Y * 0.75,
      POOL_CENTER_Y + POOL_RADIUS_Y * 0.75
    );

    sim.splashDroplets.push({
      x: clampedX + Math.sin(spreadAngle) * (8 + clampedIntensity * 10),
      y: clampedY - 4,
      vx,
      vy,
      radius: (2.2 + rSize.value * 3.6) * (0.75 + clampedIntensity * 0.35),
      targetY,
      age: 0,
      alpha: 1,
      isPoolBounce: false,
    });
  }
}

/**
 * Handles gentle cursor/touch wake disturbances across the milk pool.
 */
export function applyPoolPointerWake(
  sim: MilkSimulationState,
  x: number,
  y: number,
  vx: number,
  vy: number
): boolean {
  if (!isPointInPool(x, y)) return false;
  const speed = Math.hypot(vx, vy);
  const strength = clamp(0.45 + speed * 0.0022, 0.45, 2.8);
  injectWaveImpulse(sim.pool, x, y, -strength, 18 + Math.min(16, speed * 0.015));
  return true;
}

/**
 * Handles click/tap interactions strictly bounded to the milk pool.
 * Returns true if the click landed in the pool and triggered a splash.
 */
export function handlePoolClick(sim: MilkSimulationState, x: number, y: number): boolean {
  if (!isPointInPool(x, y)) return false;
  triggerPoolSplash(sim, x, y, 1.05);
  return true;
}

/**
 * Applies a finger/cursor smear impulse along the drag segment (prevX, prevY) -> (x, y).
 * Strictly affects only regions containing wet milk; swipes on empty background do nothing.
 */
export function applyLetterSmear(
  sim: MilkSimulationState,
  prevX: number,
  prevY: number,
  x: number,
  y: number,
  dt: number
): boolean {
  const { smear } = sim;
  const segDx = x - prevX;
  const segDy = y - prevY;
  const dist = Math.hypot(segDx, segDy);
  if (dist < 0.5) return false;

  const safeDt = clamp(dt, 0.004, 0.05);
  const speed = dist / safeDt;

  const dirX = segDx / dist;
  const dirY = segDy / dist;

  // Brush radius scales subtly with swipe speed; slow drags gently push, fast swipes stretch further
  const brushRadius = clamp(36 + speed * 0.008, 36, 56);
  const steps = Math.max(1, Math.min(8, Math.ceil(dist / 14)));
  let touchedMilk = false;

  // Target displacement impulse & velocity scale smoothly from gentle hover to fast flicks
  const speedFactor = clamp(speed / 760, 0.24, 1.9);
  const pushImpulse = clamp(dist * (0.78 + speedFactor * 0.48), 5, 96);

  const cellW = SCENE_WIDTH / smear.width;
  const cellH = SCENE_HEIGHT / smear.height;

  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const sx = prevX + segDx * t;
    const sy = prevY + segDy * t;

    if (isPointInPool(sx, sy, 1.02)) continue;
    if (!hasLetterMilkAt(sim, sx, sy, brushRadius * 0.82)) continue;

    touchedMilk = true;
    smear.idleTime = 0;
    smear.active = true;

    const minGX = Math.max(1, Math.floor((sx - brushRadius) / cellW));
    const maxGX = Math.min(smear.width - 2, Math.ceil((sx + brushRadius) / cellW));
    const minGY = Math.max(1, Math.floor((sy - brushRadius) / cellH));
    const maxGY = Math.min(smear.height - 2, Math.ceil((sy + brushRadius) / cellH));

    smear.dirtyMinX = Math.min(smear.dirtyMinX, minGX);
    smear.dirtyMaxX = Math.max(smear.dirtyMaxX, maxGX);
    smear.dirtyMinY = Math.min(smear.dirtyMinY, minGY);
    smear.dirtyMaxY = Math.max(smear.dirtyMaxY, maxGY);

    for (let gy = minGY; gy <= maxGY; gy++) {
      const py = (gy + 0.5) * cellH;
      const dy = py - sy;
      const row = gy * smear.width;
      for (let gx = minGX; gx <= maxGX; gx++) {
        const px = (gx + 0.5) * cellW;
        const dx = px - sx;
        const r2 = dx * dx + dy * dy;
        if (r2 >= brushRadius * brushRadius) continue;

        const idx = row + gx;
        // Allow milk to spread onto empty glass ahead of the finger/cursor once the brush touches milk,
        // while keeping undisturbed background cells outside the letter/wake untouched.
        const projAhead = dx * dirX + dy * dirY;
        const hasLocalMilk = smear.letterMask[idx] > 20 || smear.wake[idx] > 0.05;
        if (!hasLocalMilk && projAhead < -brushRadius * 0.25) continue;

        const r = Math.sqrt(r2);
        const falloff = Math.pow(1 - r / brushRadius, 1.35);
        const aheadBoost = hasLocalMilk ? 1.0 : clamp((projAhead + brushRadius * 0.25) / brushRadius, 0.25, 1.0);
        const w = (falloff * aheadBoost) / steps;

        // Slight lateral outward spreading perpendicular to swipe (like parting wet cream)
        const cross = dx * dirY - dy * dirX;
        const spreadSign = cross >= 0 ? 1 : -1;
        const lateral = (r / brushRadius) * 0.24 * spreadSign;

        const addDx = (dirX - dirY * lateral) * pushImpulse * w;
        const addDy = (dirY + dirX * lateral) * pushImpulse * w;

        // Smoothly redirect existing displacement & velocity in new swipe direction
        const maxDisp = 112 + speedFactor * 54;
        smear.dispX[idx] = clamp(smear.dispX[idx] + addDx, -maxDisp, maxDisp);
        smear.dispY[idx] = clamp(smear.dispY[idx] + addDy, -maxDisp * 0.85, maxDisp * 1.15);

        const targetVx = clamp(dirX * speed * 0.36, -540, 540);
        const targetVy = clamp(dirY * speed * 0.36, -540, 540);
        smear.velX[idx] += (targetVx - smear.velX[idx]) * clamp(falloff * 0.65, 0, 0.75);
        smear.velY[idx] += (targetVy - smear.velY[idx]) * clamp(falloff * 0.65, 0, 0.75);

        smear.wake[idx] = clamp(
          smear.wake[idx] + falloff * (hasLocalMilk ? 0.5 + speedFactor * 0.35 : 0.3 + speedFactor * 0.25),
          0,
          1
        );
      }
    }

    // Fast swipes stretch liquid into curved viscous wisps and shed droplets/small splashes
    if (speed > 620 && (s === 1 || s === steps)) {
      const r1 = nextRandom(sim.rngState);
      sim.rngState = r1.nextState;
      const r2 = nextRandom(sim.rngState);
      sim.rngState = r2.nextState;
      const r3 = nextRandom(sim.rngState);
      sim.rngState = r3.nextState;

      // Curved organic viscous streak off the letter edge (avoid dense straight comb lines)
      if (s === 1 || r3.value > 0.45) {
        if (sim.smearStreaks.length >= 14) sim.smearStreaks.shift();
        const streakLen = clamp(22 + speedFactor * 30, 22, 68);
        const endX = sx + dirX * streakLen + (r1.value - 0.5) * 20;
        const endY = sy + dirY * streakLen + (r2.value - 0.5) * 18 + 6;
        const bend = (r3.value - 0.5) * 24;
        sim.smearStreaks.push({
          x0: sx - dirX * 6,
          y0: sy - dirY * 6,
          cx: (sx + endX) * 0.5 - dirY * bend,
          cy: (sy + endY) * 0.5 + dirX * bend + 6,
          x1: endX,
          y1: endY,
          radius: clamp(5.5 + r1.value * 5.5, 5, 11),
          age: 0,
          duration: 0.48 + speedFactor * 0.26,
        });
      }

      // Shed separated milk droplets when swipe speed overcomes surface tension
      if (s === 1 || r2.value > 0.35) {
        const dropCount = speed > 1450 && r1.value > 0.45 ? 2 : 1;
        for (let d = 0; d < dropCount; d++) {
          if (sim.smearDroplets.length >= 28) sim.smearDroplets.shift();
          const ra = nextRandom(sim.rngState);
          sim.rngState = ra.nextState;
          const rb = nextRandom(sim.rngState);
          sim.rngState = rb.nextState;

          const isHeavyDrop = ra.value > 0.48;
          const dropRadius = isHeavyDrop ? 4.4 + rb.value * 4.6 : 2.0 + rb.value * 2.4;
          const scatter = (ra.value - 0.5) * 200;
          const vx = clamp(dirX * speed * (0.24 + rb.value * 0.16) - dirY * scatter * 0.35, -420, 420);
          const vy = clamp(dirY * speed * (0.22 + rb.value * 0.16) + dirX * scatter * 0.35, -360, 420);

          sim.smearDroplets.push({
            x: sx + dirX * (6 + rb.value * 16) + (ra.value - 0.5) * 22,
            y: sy + dirY * (6 + rb.value * 16) + (rb.value - 0.5) * 18,
            vx,
            vy,
            radius: dropRadius,
            age: 0,
            mode: isHeavyDrop && sy < 830 ? 'falling' : 'sliding',
            maxSlideAge: 0.78 + rb.value * 0.72,
          });
        }
      }
    }
  }

  return touchedMilk;
}

/**
 * Advances displaced milk gravity flow, viscous neighbor diffusion, overdamped restoration,
 * smear streaks, and shed droplets (falling into the bottom pool to splash).
 */
export function stepSmearSimulation(sim: MilkSimulationState, dt: number): void {
  const { smear } = sim;

  // Step smear streaks
  for (let i = sim.smearStreaks.length - 1; i >= 0; i--) {
    const st = sim.smearStreaks[i];
    st.age += dt;
    // Tip and curve sag smoothly downward under gravity while clinging to glass
    const sag = (32 + st.age * 42) * dt;
    st.y1 += sag;
    st.cy += sag * 0.65;
    if (st.age >= st.duration) {
      sim.smearStreaks.splice(i, 1);
    }
  }

  // Step displaced/shed droplets
  for (let i = sim.smearDroplets.length - 1; i >= 0; i--) {
    const d = sim.smearDroplets[i];
    d.age += dt;

    if (d.mode === 'sliding') {
      // Small droplets cling to glass, lose swipe momentum quickly, and slide slowly downward
      d.vx *= Math.exp(-5.2 * dt);
      d.vy = d.vy * Math.exp(-4.2 * dt) + GLASS_GRAVITY * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.radius *= Math.exp(-0.55 * dt);

      const impactY = getPoolImpactY(d.x);
      if (d.y >= impactY && isPointInPool(d.x, impactY, 1.02)) {
        if (d.radius >= 3.2) {
          triggerPoolSplash(sim, d.x, impactY, clamp(d.radius / 14, 0.25, 0.48));
        } else {
          injectWaveImpulse(sim.pool, d.x, impactY, -1.2, 16);
        }
        sim.smearDroplets.splice(i, 1);
        continue;
      }
      if (d.age >= d.maxSlideAge || d.radius < 0.85 || d.y > SCENE_HEIGHT) {
        sim.smearDroplets.splice(i, 1);
      }
    } else {
      // Larger displaced droplets fall under full gravity into the pool and splash
      d.vx *= Math.exp(-1.1 * dt);
      d.vy += GRAVITY * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;

      const impactY = getPoolImpactY(d.x);
      if (d.vy > 0 && d.y >= impactY) {
        if (isPointInPool(d.x, impactY, 1.05)) {
          const splashStrength = clamp(0.32 + (d.radius / 11) * 0.36, 0.3, 0.72);
          triggerPoolSplash(sim, d.x, impactY, splashStrength);
        }
        sim.smearDroplets.splice(i, 1);
      } else if (d.age > 2.5 || d.y > SCENE_HEIGHT) {
        sim.smearDroplets.splice(i, 1);
      }
    }
  }

  if (!smear.active) return;

  smear.idleTime += dt;

  // Brief viscous dwell before surface-tension restoration pulls milk smoothly back into letter shapes
  const restoreRamp = smoothstep(0.08, 0.45, smear.idleTime);
  const restoreRate = 2.45 * restoreRamp;
  const velDamping = Math.exp(-7.2 * dt);
  const wakeDecay = Math.exp(-(0.75 + restoreRamp * 1.95) * dt);

  const { width: w, height: h, dispX, dispY, velX, velY, wake, letterMask } = smear;

  const minX = Math.max(1, smear.dirtyMinX - 1);
  const maxX = Math.min(w - 2, smear.dirtyMaxX + 1);
  const minY = Math.max(1, smear.dirtyMinY - 1);
  const maxY = Math.min(h - 2, smear.dirtyMaxY + 1);

  let newMinX = w - 1;
  let newMaxX = 0;
  let newMinY = h - 1;
  let newMaxY = 0;
  let anyActive = false;

  for (let gy = minY; gy <= maxY; gy++) {
    const row = gy * w;
    for (let gx = minX; gx <= maxX; gx++) {
      const i = row + gx;
      let dx = dispX[i];
      let dy = dispY[i];
      let vx = velX[i];
      let vy = velY[i];
      let wk = wake[i];

      if (
        Math.abs(dx) < 0.04 &&
        Math.abs(dy) < 0.04 &&
        Math.abs(vx) < 0.25 &&
        Math.abs(vy) < 0.25 &&
        wk < 0.008
      ) {
        dispX[i] = 0;
        dispY[i] = 0;
        velX[i] = 0;
        velY[i] = 0;
        wake[i] = 0;
        continue;
      }

      // Viscous cohesive shear coupling between neighboring cells (prevents jagged tearing)
      const avgDx = (dispX[i - 1] + dispX[i + 1] + dispX[i - w] + dispX[i + w]) * 0.25;
      const avgDy = (dispY[i - 1] + dispY[i + 1] + dispY[i - w] + dispY[i + w]) * 0.25;
      const cohesion = Math.min(0.35, dt * 8.5);
      dx += (avgDx - dx) * cohesion;
      dy += (avgDy - dy) * cohesion;

      // Displaced milk gently sags downwards under gravity while disturbed, before restoration takes over
      const gravitySag = (1 - restoreRamp) * 44 * wk * (letterMask[i] > 20 ? 0.45 : 0.9);
      vy = (vy + gravitySag * dt) * velDamping;
      vx *= velDamping;

      dx += vx * dt;
      dy += vy * dt;

      // Strictly overdamped exponential restoration (zero elastic overshoot or bouncing!)
      if (restoreRate > 0) {
        const decay = Math.exp(-restoreRate * dt);
        dx *= decay;
        dy *= decay;
      }

      wk *= wakeDecay;

      dispX[i] = clamp(dx, -150, 150);
      dispY[i] = clamp(dy, -150, 150);
      velX[i] = clamp(vx, -600, 600);
      velY[i] = clamp(vy, -600, 600);
      wake[i] = wk < 0.006 ? 0 : wk;

      if (
        Math.abs(dispX[i]) >= 0.04 ||
        Math.abs(dispY[i]) >= 0.04 ||
        wake[i] >= 0.008
      ) {
        anyActive = true;
        if (gx < newMinX) newMinX = gx;
        if (gx > newMaxX) newMaxX = gx;
        if (gy < newMinY) newMinY = gy;
        if (gy > newMaxY) newMaxY = gy;
      }
    }
  }

  smear.active = anyActive;
  if (anyActive) {
    smear.dirtyMinX = newMinX;
    smear.dirtyMaxX = newMaxX;
    smear.dirtyMinY = newMinY;
    smear.dirtyMaxY = newMaxY;
  } else {
    smear.dirtyMinX = w - 1;
    smear.dirtyMaxX = 0;
    smear.dirtyMinY = h - 1;
    smear.dirtyMaxY = 0;
  }
}

export function computeSmearEnergy(smear: SmearGridState): number {
  let sum = 0;
  for (let i = 0; i < smear.dispX.length; i++) {
    sum += Math.abs(smear.dispX[i]) + Math.abs(smear.dispY[i]) + smear.wake[i] * 8;
  }
  return sum;
}

/**
 * Advances all droplets, splashes, absorptions, and pool wave physics by dt seconds.
 */
export function stepMilkSimulation(sim: MilkSimulationState, dt: number): void {
  const clampedDt = clamp(dt, 0, 0.05);
  if (clampedDt <= 0) return;
  sim.time += clampedDt;

  // 1. Step all 14 anatomical drip anchors
  for (const drip of sim.drips) {
    if (drip.reboundTimer < 1.0) {
      drip.reboundTimer = Math.min(1.0, drip.reboundTimer + clampedDt * 2.2);
    }

    if (drip.phase === 'cooldown') {
      drip.timer += clampedDt;
      drip.progress = clamp(drip.timer / drip.duration, 0, 1);
      if (drip.timer >= drip.duration) {
        drip.phase = 'gathering';
        drip.timer = 0;
        const r = nextRandom(drip.rngState);
        drip.rngState = r.nextState;
        drip.duration = drip.config.gatherDuration * (0.82 + r.value * 0.38);
        drip.progress = 0;
      }
    } else if (drip.phase === 'gathering') {
      drip.timer += clampedDt;
      drip.progress = clamp(drip.timer / drip.duration, 0, 1);
      if (drip.timer >= drip.duration) {
        drip.phase = 'stretching';
        drip.timer = 0;
        const r = nextRandom(drip.rngState);
        drip.rngState = r.nextState;
        drip.duration = drip.config.stretchDuration * (0.85 + r.value * 0.34);
        drip.progress = 0;
      }
    } else if (drip.phase === 'stretching') {
      drip.timer += clampedDt;
      drip.progress = clamp(drip.timer / drip.duration, 0, 1);
      if (drip.timer >= drip.duration) {
        // Pinch off! Release droplet into gravity-driven freefall
        drip.phase = 'falling';
        drip.timer = 0;
        drip.progress = 0;
        drip.dropX = drip.config.x;
        drip.dropY = drip.config.y + drip.config.maxStretch * 0.85;
        drip.dropVy = 48;
        drip.wobblePhase = 0;
        drip.wobbleAmp = 0.28;
        drip.reboundTimer = 0;
      }
    } else if (drip.phase === 'falling') {
      drip.dropVy += GRAVITY * clampedDt;
      drip.dropY += drip.dropVy * clampedDt;
      drip.wobblePhase += clampedDt * 28;
      drip.wobbleAmp *= Math.exp(-3.5 * clampedDt);

      const impactY =
        drip.config.targetType === 'pool'
          ? getPoolImpactY(drip.dropX)
          : drip.config.targetY;

      if (drip.dropY >= impactY) {
        if (drip.config.targetType === 'pool') {
          const splashStrength = clamp(0.42 + (drip.config.radius / 14) * 0.2, 0.38, 0.65);
          triggerPoolSplash(sim, drip.dropX, impactY, splashStrength);
        } else {
          if (sim.absorptions.length >= 16) sim.absorptions.shift();
          sim.absorptions.push({
            x: drip.dropX,
            y: impactY,
            radius: drip.config.radius,
            age: 0,
            duration: 0.45,
          });
        }

        // Transition back to staggered cooldown
        drip.phase = 'cooldown';
        drip.timer = 0;
        const r = nextRandom(drip.rngState);
        drip.rngState = r.nextState;
        drip.duration = drip.config.baseCooldown * (0.72 + r.value * 0.62);
        drip.progress = 0;
      }
    }
  }

  // 2. Step crown splashes
  for (let i = sim.crowns.length - 1; i >= 0; i--) {
    const c = sim.crowns[i];
    c.age += clampedDt;
    if (c.age >= c.duration) {
      sim.crowns.splice(i, 1);
    }
  }

  // 3. Step secondary airborne splash droplets
  for (let i = sim.splashDroplets.length - 1; i >= 0; i--) {
    const d = sim.splashDroplets[i];
    d.age += clampedDt;
    d.vy += GRAVITY * clampedDt;
    d.x += d.vx * clampedDt;
    d.y += d.vy * clampedDt;

    if (d.vy > 0 && d.y >= d.targetY) {
      // Micro-ripple when secondary droplet falls back into the milk pool
      if (isPointInPool(d.x, d.targetY, 1.05)) {
        injectWaveImpulse(sim.pool, d.x, d.targetY, -d.radius * 0.45, 12 + d.radius * 2);
      }
      sim.splashDroplets.splice(i, 1);
    } else if (d.age > 2.2) {
      sim.splashDroplets.splice(i, 1);
    }
  }

  // 4. Step letter absorption pulses
  for (let i = sim.absorptions.length - 1; i >= 0; i--) {
    const a = sim.absorptions[i];
    a.age += clampedDt;
    if (a.age >= a.duration) {
      sim.absorptions.splice(i, 1);
    }
  }

  // 5. Step liquid smear & automatic restoration
  stepSmearSimulation(sim, clampedDt);

  // 6. Step shallow-water wave heightfield
  stepWaveField(sim.pool, clampedDt);
}

/**
 * Computes total kinetic/potential wave energy inside the pool (for testing & settling verification).
 */
export function computePoolEnergy(pool: WavePoolState): number {
  let sum = 0;
  for (let i = 0; i < pool.heights.length; i++) {
    const h = pool.heights[i];
    const v = pool.velocities[i];
    sum += h * h + v * v * 0.05;
  }
  return sum;
}
