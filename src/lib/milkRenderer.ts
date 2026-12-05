import {
  CrownSplash,
  DripState,
  MilkSimulationState,
  POOL_CENTER_X,
  POOL_CENTER_Y,
  POOL_RADIUS_X,
  POOL_RADIUS_Y,
  SCENE_HEIGHT,
  SCENE_WIDTH,
  SMEAR_GRID_H,
  SMEAR_GRID_W,
  SmearGridState,
  SmearStreak,
  SmearedDroplet,
  SplashDroplet,
  WAVE_GRID_H,
  WAVE_GRID_W,
  clamp,
  populateSmearMaskFromRgba,
  smoothstep,
} from './milkPhysics';

export const SMEAR_TEX_W = 768;
export const SMEAR_TEX_H = 512;

export interface MilkRenderResources {
  letterCanvas: HTMLCanvasElement;
  shadowedLetterCanvas: HTMLCanvasElement;
  compositeCanvas: HTMLCanvasElement;
  compositeCtx: CanvasRenderingContext2D;
  flowBuffer: HTMLCanvasElement;
  poolCanvas: HTMLCanvasElement;
  poolCtx: CanvasRenderingContext2D;
  poolImageData: ImageData;
  letterMask: Uint8Array;
  smearSrcData: Uint8ClampedArray;
  smearCanvas: HTMLCanvasElement;
  smearCtx: CanvasRenderingContext2D;
  smearImageData: ImageData;
  smearShadowCanvas: HTMLCanvasElement;
  smearShadowCtx: CanvasRenderingContext2D;
}

export function createMilkRenderResources(letterImg: HTMLImageElement): MilkRenderResources {
  const letterCanvas = document.createElement('canvas');
  letterCanvas.width = SCENE_WIDTH;
  letterCanvas.height = SCENE_HEIGHT;
  const lctx = letterCanvas.getContext('2d')!;
  lctx.drawImage(letterImg, 0, 0, SCENE_WIDTH, SCENE_HEIGHT);

  // Pre-bake subtle ambient depth shadow once at startup (avoids expensive per-frame shadowBlur)
  const shadowedLetterCanvas = document.createElement('canvas');
  shadowedLetterCanvas.width = SCENE_WIDTH;
  shadowedLetterCanvas.height = SCENE_HEIGHT;
  const sctx = shadowedLetterCanvas.getContext('2d')!;
  sctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
  sctx.shadowBlur = 14;
  sctx.shadowOffsetY = 6;
  sctx.drawImage(letterCanvas, 0, 0);

  const flowBuffer = document.createElement('canvas');
  flowBuffer.width = Math.round(SCENE_WIDTH * 0.5);
  flowBuffer.height = Math.round(SCENE_HEIGHT * 0.5);

  const poolCanvas = document.createElement('canvas');
  poolCanvas.width = WAVE_GRID_W;
  poolCanvas.height = WAVE_GRID_H;
  const poolCtx = poolCanvas.getContext('2d')!;
  const poolImageData = poolCtx.createImageData(WAVE_GRID_W, WAVE_GRID_H);

  // Prepare 0.5x source texture & coarse letter alpha mask for real-time smearing
  const smearCanvas = document.createElement('canvas');
  smearCanvas.width = SMEAR_TEX_W;
  smearCanvas.height = SMEAR_TEX_H;
  const smearCtx = smearCanvas.getContext('2d')!;
  smearCtx.drawImage(letterCanvas, 0, 0, SMEAR_TEX_W, SMEAR_TEX_H);
  const smearSrcImageData = smearCtx.getImageData(0, 0, SMEAR_TEX_W, SMEAR_TEX_H);
  const smearSrcData = new Uint8ClampedArray(smearSrcImageData.data);
  const smearImageData = smearCtx.createImageData(SMEAR_TEX_W, SMEAR_TEX_H);

  const tempSmearMask = {
    width: SMEAR_GRID_W,
    height: SMEAR_GRID_H,
    letterMask: new Uint8Array(SMEAR_GRID_W * SMEAR_GRID_H),
  } as SmearGridState;
  populateSmearMaskFromRgba(tempSmearMask, smearSrcData, SMEAR_TEX_W, SMEAR_TEX_H);

  const compositeCanvas = document.createElement('canvas');
  compositeCanvas.width = SCENE_WIDTH;
  compositeCanvas.height = SCENE_HEIGHT;
  const compositeCtx = compositeCanvas.getContext('2d')!;

  const smearShadowCanvas = document.createElement('canvas');
  smearShadowCanvas.width = SMEAR_GRID_W;
  smearShadowCanvas.height = SMEAR_GRID_H;
  const smearShadowCtx = smearShadowCanvas.getContext('2d')!;

  return {
    letterCanvas,
    shadowedLetterCanvas,
    compositeCanvas,
    compositeCtx,
    flowBuffer,
    poolCanvas,
    poolCtx,
    poolImageData,
    letterMask: tempSmearMask.letterMask,
    smearSrcData,
    smearCanvas,
    smearCtx,
    smearImageData,
    smearShadowCanvas,
    smearShadowCtx,
  };
}

/**
 * Draws a 3D studio-lit creamy milk bead/droplet with upper-left catchlight
 * and warm-ivory underside curvature shadow.
 */
function drawMilkBead(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  alpha = 1,
  includeShadow = false
): void {
  if (rx <= 0.4 || ry <= 0.4 || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(cx, cy);
  ctx.scale(rx, ry);

  if (includeShadow) {
    ctx.beginPath();
    ctx.arc(0.06, 0.12, 1.05, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fill();
  }

  // Main creamy milk body gradient (matching reference ivory-white shading)
  const grad = ctx.createRadialGradient(-0.32, -0.34, 0.08, 0.08, 0.12, 1.15);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.35, '#fbfaf7');
  grad.addColorStop(0.7, '#e6e2da');
  grad.addColorStop(0.92, '#bab5ad');
  grad.addColorStop(1, '#d6d2ca');

  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Crisp glossy wet catchlight at upper-left
  ctx.beginPath();
  ctx.ellipse(-0.3, -0.34, 0.27, 0.16, -0.55, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fill();

  // Soft bottom bounce reflection
  ctx.beginPath();
  ctx.ellipse(0.08, 0.62, 0.34, 0.12, 0.15, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.fill();

  ctx.restore();
}

/**
 * Draws an organic falling teardrop milk droplet (heavy rounded bulb, softly tapered crown).
 */
function drawFallingTeardrop(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number
): void {
  if (rx <= 0.5 || ry <= 0.5) return;
  ctx.save();
  ctx.translate(cx, cy);

  // Subtle ambient shadow behind falling droplet
  ctx.beginPath();
  ctx.moveTo(0, -ry * 1.18);
  ctx.bezierCurveTo(rx * 0.68, -ry * 0.45, rx * 1.06, ry * 0.15, rx * 0.96, ry * 0.52);
  ctx.bezierCurveTo(rx * 0.85, ry * 1.02, -rx * 0.85, ry * 1.02, -rx * 0.96, ry * 0.52);
  ctx.bezierCurveTo(-rx * 1.06, ry * 0.15, -rx * 0.68, -ry * 0.45, 0, -ry * 1.18);
  ctx.closePath();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.save();
  ctx.translate(1.5, 2.5);
  ctx.fill();
  ctx.restore();

  // Creamy studio-shaded teardrop body
  const grad = ctx.createRadialGradient(-rx * 0.3, -ry * 0.12, rx * 0.1, rx * 0.1, ry * 0.2, ry * 1.25);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.38, '#faf9f6');
  grad.addColorStop(0.74, '#e3dfd7');
  grad.addColorStop(0.94, '#b8b3ab');
  grad.addColorStop(1, '#d2cec6');

  ctx.beginPath();
  ctx.moveTo(0, -ry * 1.18);
  ctx.bezierCurveTo(rx * 0.65, -ry * 0.45, rx * 1.04, ry * 0.14, rx * 0.95, ry * 0.52);
  ctx.bezierCurveTo(rx * 0.84, ry * 1.02, -rx * 0.84, ry * 1.02, -rx * 0.95, ry * 0.52);
  ctx.bezierCurveTo(-rx * 1.04, ry * 0.14, -rx * 0.65, -ry * 0.45, 0, -ry * 1.18);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Wet vertical-curved highlight on left shoulder
  ctx.beginPath();
  ctx.ellipse(-rx * 0.34, ry * 0.14, rx * 0.22, ry * 0.36, -0.22, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.fill();

  // Bottom rim catchlight
  ctx.beginPath();
  ctx.ellipse(rx * 0.08, ry * 0.72, rx * 0.32, ry * 0.1, 0.1, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.fill();

  ctx.restore();
}

/**
 * Draws the viscous meniscus neck & growing/stretching droplet attached to a letter root,
 * or the detached wobbling droplet accelerating under gravity.
 */
function drawDrip(ctx: CanvasRenderingContext2D, drip: DripState): void {
  const { config, phase, progress, reboundTimer } = drip;
  const r = config.radius;
  // Tuck root 3px inside the sculpted letter edge for a seamless liquid join
  const attachY = config.y - 3;

  if (phase === 'cooldown') {
    const rebound =
      reboundTimer < 1
        ? Math.exp(-6.5 * reboundTimer) * Math.cos(17 * reboundTimer) * 3.5
        : 0;
    const domeR = r * (0.36 + progress * 0.18);
    const rootY = attachY + 2 + Math.max(-2, rebound * 0.35);
    drawMilkBead(ctx, config.x, rootY, domeR * 1.15, domeR * 0.8, 0.98, false);
    return;
  }

  if (phase === 'gathering') {
    const ease = 1 - Math.pow(1 - progress, 2.1);
    const curR = r * (0.42 + ease * 0.54);
    const bulgeY = config.y - 1 + ease * (r * 0.58);

    const bridgeGrad = ctx.createLinearGradient(
      config.x - curR,
      attachY,
      config.x + curR,
      bulgeY + curR
    );
    bridgeGrad.addColorStop(0, '#fcfbf8');
    bridgeGrad.addColorStop(0.55, '#ece8e1');
    bridgeGrad.addColorStop(1, '#c4bfb7');

    ctx.beginPath();
    ctx.moveTo(config.x - curR * 1.32, attachY);
    ctx.quadraticCurveTo(config.x - curR * 0.98, bulgeY, config.x, bulgeY + curR * 0.88);
    ctx.quadraticCurveTo(config.x + curR * 0.98, bulgeY, config.x + curR * 1.32, attachY);
    ctx.closePath();
    ctx.fillStyle = bridgeGrad;
    ctx.fill();

    drawMilkBead(ctx, config.x, bulgeY, curR * 0.96, curR * 1.04, 1, false);
    return;
  }

  if (phase === 'stretching') {
    const stretchEase = progress * progress * (1.25 - 0.25 * progress);
    const dist = 7 + stretchEase * config.maxStretch;
    const dropCy = config.y + dist;

    const pinch = smoothstep(0.55, 1.0, progress);
    const neckHalfW = r * (0.58 * (1 - pinch * 0.76));
    const rootHalfW = r * (1.14 - pinch * 0.28);
    const bulbRx = r * (0.94 - pinch * 0.08);
    const bulbRy = r * (1.08 + stretchEase * 0.24);

    const neckGrad = ctx.createLinearGradient(config.x - rootHalfW, attachY, config.x + rootHalfW, dropCy);
    neckGrad.addColorStop(0, '#ffffff');
    neckGrad.addColorStop(0.45, '#f2efe9');
    neckGrad.addColorStop(0.85, '#ccc7bf');
    neckGrad.addColorStop(1, '#b5b0a8');

    const waistY = config.y + dist * (0.52 + pinch * 0.14);

    ctx.beginPath();
    ctx.moveTo(config.x - rootHalfW, attachY);
    ctx.bezierCurveTo(
      config.x - rootHalfW * 0.76,
      config.y + dist * 0.24,
      config.x - neckHalfW,
      waistY - dist * 0.12,
      config.x - neckHalfW,
      waistY
    );
    ctx.bezierCurveTo(
      config.x - neckHalfW,
      waistY + dist * 0.16,
      config.x - bulbRx * 0.85,
      dropCy - bulbRy * 0.5,
      config.x - bulbRx * 0.92,
      dropCy
    );
    ctx.arc(config.x, dropCy, bulbRx * 0.92, Math.PI, 0, true);
    ctx.bezierCurveTo(
      config.x + bulbRx * 0.85,
      dropCy - bulbRy * 0.5,
      config.x + neckHalfW,
      waistY + dist * 0.16,
      config.x + neckHalfW,
      waistY
    );
    ctx.bezierCurveTo(
      config.x + neckHalfW,
      waistY - dist * 0.12,
      config.x + rootHalfW * 0.76,
      config.y + dist * 0.24,
      config.x + rootHalfW,
      attachY
    );
    ctx.closePath();
    ctx.fillStyle = neckGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(config.x - rootHalfW * 0.42, attachY + 3);
    ctx.quadraticCurveTo(
      config.x - neckHalfW * 0.45,
      waistY,
      config.x - bulbRx * 0.35,
      dropCy - bulbRy * 0.25
    );
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 - pinch * 0.2})`;
    ctx.lineWidth = Math.max(1.2, r * 0.16);
    ctx.lineCap = 'round';
    ctx.stroke();

    drawMilkBead(ctx, config.x, dropCy, bulbRx, bulbRy, 1, false);
    return;
  }

  if (phase === 'falling') {
    if (reboundTimer < 0.8) {
      const rebound = Math.exp(-6 * reboundTimer) * Math.cos(16 * reboundTimer) * 4.5;
      const rootR = r * (0.52 - reboundTimer * 0.22);
      drawMilkBead(ctx, config.x, attachY + 2 + rebound, rootR * 1.15, rootR * 0.8, 0.96, false);
    }

    const wobble = Math.sin(drip.wobblePhase) * drip.wobbleAmp;
    const speedStretch = clamp(drip.dropVy / 1400, 0, 0.32);
    const scaleY = 1.12 + speedStretch + wobble;
    const scaleX = 1 / Math.sqrt(Math.max(0.65, scaleY));

    drawFallingTeardrop(ctx, drip.dropX, drip.dropY, r * 0.84 * scaleX, r * 0.9 * scaleY);
  }
}

/**
 * Renders the shallow-water wave heightfield into the offscreen ImageData buffer
 * with crisp studio-lit creamy milk normals, specular crests, and clean puddle rim.
 */
function renderPoolImageData(sim: MilkSimulationState, res: MilkRenderResources): void {
  const { pool } = sim;
  const { width: w, height: h, heights } = pool;
  const data = res.poolImageData.data;

  const halfW = (w - 1) * 0.5;
  const halfH = (h - 1) * 0.5;

  const lx = -0.34;
  const ly = -0.62;
  const lz = 0.706;
  const hx = -0.18;
  const hy = -0.44;
  const hz = 0.879;

  for (let y = 0; y < h; y++) {
    const ny = (y - halfH) / halfH;
    const ny2 = ny * ny;
    const row = y * w;

    for (let x = 0; x < w; x++) {
      const nx = (x - halfW) / halfW;
      const r2 = nx * nx + ny2;
      const p4 = (row + x) * 4;

      if (r2 >= 1.0) {
        data[p4] = 235;
        data[p4 + 1] = 232;
        data[p4 + 2] = 226;
        data[p4 + 3] = 0;
        continue;
      }

      const r = Math.sqrt(r2);
      const i = row + x;

      const hL = x > 0 ? heights[i - 1] : 0;
      const hR = x < w - 1 ? heights[i + 1] : 0;
      const hU = y > 0 ? heights[i - w] : 0;
      const hD = y < h - 1 ? heights[i + w] : 0;

      // High-definition milk ripple normal slopes
      const dhx = (hR - hL) * 4.8;
      const dhy = (hD - hU) * 9.6;

      // Gentle meniscus curvature across the puddle
      const domeNx = nx * 0.18;
      const domeNy = ny * 0.34;

      const sx = -dhx - domeNx;
      const sy = -dhy - domeNy;
      const sz = 1.0;
      const invLen = 1 / Math.sqrt(sx * sx + sy * sy + sz * sz);
      const normX = sx * invLen;
      const normY = sy * invLen;
      const normZ = sz * invLen;

      const ndotl = clamp(normX * lx + normY * ly + normZ * lz, 0.1, 1.0);
      const ndoth = clamp(normX * hx + normY * hy + normZ * hz, 0, 1);
      const spec = Math.pow(ndoth, 34);

      // Rich creamy milk puddle palette with distinct silver-cream troughs and bright specular crests
      const centerCore = Math.exp(-r2 * 1.1);
      const restingMeniscus = Math.sin(r * 16.0) * 0.028 * (1 - r);
      const crestBoost = clamp(heights[i] * 0.44, -0.34, 0.38);

      const baseTone = 0.52 + ndotl * 0.34 + centerCore * 0.13 + crestBoost + restingMeniscus;
      const rCol = clamp(Math.round(baseTone * 246 + spec * 135), 0, 255);
      const gCol = clamp(Math.round(baseTone * 242 + spec * 136), 0, 255);
      const bCol = clamp(Math.round(baseTone * 236 + spec * 138), 0, 255);

      // Keep solid creamy milk out to r=0.84 so outer droplets (d, y) splash cleanly into visible milk
      const waveEdgeLift = clamp(Math.abs(heights[i]) * 0.08, 0, 0.08);
      const rimAlpha = 1 - smoothstep(0.82, 0.995, r - waveEdgeLift);
      const alpha = clamp(Math.pow(rimAlpha, 0.72) * 0.97, 0, 1);

      data[p4] = rCol;
      data[p4 + 1] = gCol;
      data[p4 + 2] = bCol;
      data[p4 + 3] = Math.round(alpha * 255);
    }
  }

  res.poolCtx.putImageData(res.poolImageData, 0, 0);
}

/**
 * Draws a sculpted 3D-shaded milk crown splash rising from the pool.
 */
function drawCrownSplash(ctx: CanvasRenderingContext2D, crown: CrownSplash): void {
  const t = clamp(crown.age / crown.duration, 0, 1);
  if (t >= 1) return;

  const riseT = clamp(t / 0.34, 0, 1);
  const rise = 1 - Math.pow(1 - riseT, 3);
  const collapse = t > 0.3 ? 1 - smoothstep(0.3, 1.0, t) : 1.0;

  const maxWallH = (26 + crown.intensity * 54) * rise * collapse;
  const rx = (22 + crown.intensity * 40) * (0.45 + 0.72 * smoothstep(0, 0.85, t));
  const ry = rx * 0.27;
  const alpha = t > 0.76 ? 1 - smoothstep(0.76, 1.0, t) : 1.0;

  if (maxWallH < 1.5 || alpha <= 0.01) return;

  ctx.save();
  ctx.globalAlpha *= alpha;

  // Concave flared liquid geometry: narrower pooled base (0.72*rx) flaring outward to cusp rim (1.28*rx)
  const baseRx = rx * 0.74;
  const flareRx = rx * (1.16 + 0.22 * rise);
  const flareRy = ry * (1.16 + 0.22 * rise);

  const n = crown.cuspCount;
  const backPts: { x: number; y: number; tipY: number }[] = [];
  const frontPts: { x: number; y: number; tipY: number }[] = [];

  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2 + 0.22;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const x = crown.x + cosA * flareRx;
    const baseY = crown.y + sinA * flareRy;
    const cuspH = maxWallH * crown.cuspOffsets[i] * (0.76 + 0.28 * (1 - Math.abs(cosA) * 0.25));
    const tipY = baseY - cuspH;
    const pt = { x, y: baseY, tipY };
    if (sinA < 0) backPts.push(pt);
    else frontPts.push(pt);
  }

  backPts.sort((a, b) => a.x - b.x);
  frontPts.sort((a, b) => a.x - b.x);

  const leftWallTipY = crown.y - maxWallH * 0.42;
  const rightWallTipY = crown.y - maxWallH * 0.42;

  // 1. Back rim wall + concave inner bowl shadow (smooth concave flare from baseRx to flareRx)
  ctx.beginPath();
  ctx.moveTo(crown.x - baseRx, crown.y);
  ctx.quadraticCurveTo(
    crown.x - baseRx * 0.96,
    crown.y - maxWallH * 0.16,
    crown.x - flareRx,
    leftWallTipY
  );
  for (let i = 0; i < backPts.length; i++) {
    const p = backPts[i];
    const prevX = i === 0 ? crown.x - flareRx : backPts[i - 1].x;
    const prevY = i === 0 ? leftWallTipY : backPts[i - 1].tipY;
    const midX = (prevX + p.x) * 0.5;
    const valleyY = Math.max(prevY, p.tipY) + maxWallH * 0.24;
    ctx.quadraticCurveTo(midX, valleyY, p.x, p.tipY);
  }
  ctx.quadraticCurveTo(
    crown.x + flareRx * 0.92,
    crown.y - maxWallH * 0.22,
    crown.x + flareRx,
    rightWallTipY
  );
  ctx.quadraticCurveTo(
    crown.x + baseRx * 0.96,
    crown.y - maxWallH * 0.16,
    crown.x + baseRx,
    crown.y
  );
  ctx.ellipse(crown.x, crown.y, baseRx, ry * 0.9, 0, 0, Math.PI, false);
  ctx.closePath();

  const innerGrad = ctx.createLinearGradient(crown.x, crown.y - maxWallH, crown.x, crown.y + ry);
  innerGrad.addColorStop(0, '#f1ede6');
  innerGrad.addColorStop(0.55, '#c6c1b9');
  innerGrad.addColorStop(1, '#e4e0d8');
  ctx.fillStyle = innerGrad;
  ctx.fill();

  // 2. Front sculpted flared milk wall + curved cusp spikes
  ctx.beginPath();
  ctx.moveTo(crown.x - baseRx * 1.04, crown.y + ry * 0.12);
  ctx.quadraticCurveTo(
    crown.x - baseRx * 0.94,
    crown.y - maxWallH * 0.15,
    crown.x - flareRx,
    leftWallTipY
  );
  for (let i = 0; i < frontPts.length; i++) {
    const p = frontPts[i];
    const prevX = i === 0 ? crown.x - flareRx : frontPts[i - 1].x;
    const prevY = i === 0 ? leftWallTipY : frontPts[i - 1].tipY;
    const midX = (prevX + p.x) * 0.5;
    const valleyY = Math.max(prevY, p.tipY) + maxWallH * 0.3;
    ctx.quadraticCurveTo(midX, valleyY, p.x, p.tipY);
  }
  ctx.quadraticCurveTo(
    crown.x + flareRx * 0.94,
    crown.y - maxWallH * 0.18,
    crown.x + flareRx,
    rightWallTipY
  );
  ctx.quadraticCurveTo(
    crown.x + baseRx * 0.94,
    crown.y - maxWallH * 0.15,
    crown.x + baseRx * 1.04,
    crown.y + ry * 0.12
  );
  ctx.ellipse(crown.x, crown.y + ry * 0.12, baseRx * 1.04, ry * 0.92, 0, 0, Math.PI, false);
  ctx.closePath();

  const frontGrad = ctx.createLinearGradient(
    crown.x - flareRx * 0.6,
    crown.y - maxWallH,
    crown.x + flareRx * 0.5,
    crown.y + ry
  );
  frontGrad.addColorStop(0, '#ffffff');
  frontGrad.addColorStop(0.42, '#f6f3ed');
  frontGrad.addColorStop(0.84, '#d9d4cc');
  frontGrad.addColorStop(1, '#ede9e1');
  ctx.fillStyle = frontGrad;
  ctx.fill();

  // Luminous wet crest rim
  ctx.beginPath();
  ctx.moveTo(crown.x - flareRx, leftWallTipY);
  for (let i = 0; i < frontPts.length; i++) {
    const p = frontPts[i];
    const prevX = i === 0 ? crown.x - flareRx : frontPts[i - 1].x;
    const prevY = i === 0 ? leftWallTipY : frontPts[i - 1].tipY;
    const midX = (prevX + p.x) * 0.5;
    const valleyY = Math.max(prevY, p.tipY) + maxWallH * 0.3;
    ctx.quadraticCurveTo(midX, valleyY, p.x, p.tipY);
  }
  ctx.quadraticCurveTo(
    crown.x + flareRx * 0.94,
    crown.y - maxWallH * 0.18,
    crown.x + flareRx,
    rightWallTipY
  );
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  const beadR = 2.0 + crown.intensity * 1.5;
  for (const p of backPts) {
    drawMilkBead(ctx, p.x, p.tipY, beadR * 0.78, beadR * 0.88, 0.92, false);
  }
  for (const p of frontPts) {
    drawMilkBead(ctx, p.x, p.tipY, beadR * 0.95, beadR * 1.05, 0.98, false);
  }

  ctx.restore();
}

function drawSplashDroplet(ctx: CanvasRenderingContext2D, d: SplashDroplet): void {
  const speed = Math.hypot(d.vx, d.vy);
  const stretch = clamp(speed / 720, 0, 0.35);
  const angle = Math.atan2(d.vy, d.vx);

  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(angle + Math.PI * 0.5);
  drawMilkBead(ctx, 0, 0, d.radius * (1 - stretch * 0.35), d.radius * (1 + stretch), d.alpha, true);
  ctx.restore();
}

function drawSmearStreak(ctx: CanvasRenderingContext2D, st: SmearStreak): void {
  const t = clamp(st.age / st.duration, 0, 1);
  // Streak extends smoothly then retracts/fades cleanly
  const alpha = t < 0.65 ? 1 : 1 - smoothstep(0.65, 1.0, t);
  if (alpha <= 0.02) return;

  const shrink = 1 - t * 0.58;
  const r0 = st.radius * shrink;
  const r1 = Math.max(1.8, st.radius * 0.48 * shrink);

  const dx = st.x1 - st.x0;
  const dy = st.y1 - st.y0;
  const len = Math.hypot(dx, dy);
  if (len < 4) return;

  const nx = -dy / len;
  const ny = dx / len;
  const cMidX = st.cx;
  const cMidY = st.cy;
  const waistR = (r0 + r1) * 0.34;

  ctx.save();
  ctx.globalAlpha *= alpha * 0.92;

  const grad = ctx.createLinearGradient(st.x0, st.y0, st.x1, st.y1);
  grad.addColorStop(0, '#f7f5f0');
  grad.addColorStop(0.45, '#ffffff');
  grad.addColorStop(1, '#dedad2');

  ctx.beginPath();
  ctx.moveTo(st.x0 + nx * r0, st.y0 + ny * r0);
  ctx.quadraticCurveTo(cMidX + nx * waistR, cMidY + ny * waistR, st.x1 + nx * r1, st.y1 + ny * r1);
  ctx.arc(st.x1, st.y1, r1, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
  ctx.quadraticCurveTo(cMidX - nx * waistR, cMidY - ny * waistR, st.x0 - nx * r0, st.y0 - ny * r0);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Wet curved specular thread along spine
  ctx.beginPath();
  ctx.moveTo(st.x0 + nx * r0 * 0.32, st.y0 + ny * r0 * 0.32);
  ctx.quadraticCurveTo(cMidX + nx * waistR * 0.35, cMidY + ny * waistR * 0.35, st.x1, st.y1);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = Math.max(1.2, r1 * 0.52);
  ctx.lineCap = 'round';
  ctx.stroke();

  drawMilkBead(ctx, st.x1, st.y1, r1 * 1.18, r1 * 1.18, alpha * 0.96, true);
  ctx.restore();
}

function drawSmearedDroplet(ctx: CanvasRenderingContext2D, d: SmearedDroplet): void {
  const speed = Math.hypot(d.vx, d.vy);
  const stretch = clamp(speed / 680, 0, 0.3);
  const angle = Math.atan2(d.vy, d.vx);
  const fade =
    d.mode === 'sliding' && d.age > d.maxSlideAge * 0.72
      ? 1 - smoothstep(d.maxSlideAge * 0.72, d.maxSlideAge, d.age)
      : 1;

  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(angle + Math.PI * 0.5);
  drawMilkBead(ctx, 0, 0, d.radius * (1 - stretch * 0.25), d.radius * (1 + stretch), fade, true);
  ctx.restore();
}

/**
 * Updates ONLY the dirty smeared bounding box in smearImageData using bilinear inverse advection,
 * wet furrow thinning, and leading-ridge specular gloss, returning the scene-space dirty rectangle.
 */
function renderSmearDirtyRect(
  sim: MilkSimulationState,
  res: MilkRenderResources
): { rx0: number; ry0: number; rw: number; rh: number } | null {
  const { smear } = sim;
  if (!smear.active || smear.dirtyMaxX < smear.dirtyMinX || smear.dirtyMaxY < smear.dirtyMinY) {
    return null;
  }

  const gw = smear.width;
  const gh = smear.height;
  const scaleX = SMEAR_TEX_W / gw; // 4
  const scaleY = SMEAR_TEX_H / gh; // 4

  // Pad dirty region in grid cells so displaced milk near the boundary is never clipped
  const padCells = 3;
  const gMinX = Math.max(0, smear.dirtyMinX - padCells);
  const gMaxX = Math.min(gw - 1, smear.dirtyMaxX + padCells);
  const gMinY = Math.max(0, smear.dirtyMinY - padCells);
  const gMaxY = Math.min(gh - 1, smear.dirtyMaxY + padCells);

  const px0 = Math.max(0, Math.floor(gMinX * scaleX));
  const px1 = Math.min(SMEAR_TEX_W - 1, Math.ceil((gMaxX + 1) * scaleX) - 1);
  const py0 = Math.max(0, Math.floor(gMinY * scaleY));
  const py1 = Math.min(SMEAR_TEX_H - 1, Math.ceil((gMaxY + 1) * scaleY) - 1);

  const src = res.smearSrcData;
  const dst = res.smearImageData.data;
  const { dispX, dispY, wake } = smear;
  const invScaleToTex = SMEAR_TEX_W / SCENE_WIDTH; // 0.5

  for (let py = py0; py <= py1; py++) {
    const gyf = (py + 0.5) / scaleY - 0.5;
    const gy0 = clamp(Math.floor(gyf), 0, gh - 1);
    const gy1 = Math.min(gh - 1, gy0 + 1);
    const ty = clamp(gyf - gy0, 0, 1);

    const row0 = gy0 * gw;
    const row1 = gy1 * gw;
    const dstRow = py * SMEAR_TEX_W;

    for (let px = px0; px <= px1; px++) {
      const gxf = (px + 0.5) / scaleX - 0.5;
      const gx0 = clamp(Math.floor(gxf), 0, gw - 1);
      const gx1 = Math.min(gw - 1, gx0 + 1);
      const tx = clamp(gxf - gx0, 0, 1);

      const i00 = row0 + gx0;
      const i10 = row0 + gx1;
      const i01 = row1 + gx0;
      const i11 = row1 + gx1;

      const w00 = (1 - tx) * (1 - ty);
      const w10 = tx * (1 - ty);
      const w01 = (1 - tx) * ty;
      const w11 = tx * ty;

      const dx = dispX[i00] * w00 + dispX[i10] * w10 + dispX[i01] * w01 + dispX[i11] * w11;
      const dy = dispY[i00] * w00 + dispY[i10] * w10 + dispY[i01] * w01 + dispY[i11] * w11;
      const wk = wake[i00] * w00 + wake[i10] * w10 + wake[i01] * w01 + wake[i11] * w11;

      const outIdx = (dstRow + px) * 4;

      if (Math.abs(dx) < 0.08 && Math.abs(dy) < 0.08 && wk < 0.01) {
        dst[outIdx] = src[outIdx];
        dst[outIdx + 1] = src[outIdx + 1];
        dst[outIdx + 2] = src[outIdx + 2];
        dst[outIdx + 3] = src[outIdx + 3];
        continue;
      }

      // Inverse advection into original sculpted milk texture
      const sx = clamp(px - dx * invScaleToTex, 0, SMEAR_TEX_W - 1.001);
      const sy = clamp(py - dy * invScaleToTex, 0, SMEAR_TEX_H - 1.001);
      const sx0 = sx | 0;
      const sy0 = sy | 0;
      const fx = sx - sx0;
      const fy = sy - sy0;

      const s00 = (sy0 * SMEAR_TEX_W + sx0) * 4;
      const s10 = s00 + 4;
      const s01 = s00 + SMEAR_TEX_W * 4;
      const s11 = s01 + 4;

      const sw00 = (1 - fx) * (1 - fy);
      const sw10 = fx * (1 - fy);
      const sw01 = (1 - fx) * fy;
      const sw11 = fx * fy;

      let r = src[s00] * sw00 + src[s10] * sw10 + src[s01] * sw01 + src[s11] * sw11;
      let g = src[s00 + 1] * sw00 + src[s10 + 1] * sw10 + src[s01 + 1] * sw01 + src[s11 + 1] * sw11;
      let b = src[s00 + 2] * sw00 + src[s10 + 2] * sw10 + src[s01 + 2] * sw01 + src[s11 + 2] * sw11;
      let a = src[s00 + 3] * sw00 + src[s10 + 3] * sw10 + src[s01 + 3] * sw01 + src[s11 + 3] * sw11;

      if (a > 6 && wk > 0.02) {
        // Compute wet specular ridge highlight from spatial gradient of displacement
        const ridge = clamp((Math.hypot(dx, dy) / 55) * wk, 0, 1);
        const origA = src[outIdx + 3];
        // Slight thinning inside swept furrow on glass, glossy rim boost on pushed milk
        if (origA > 140 && a < 210) {
          a *= 1 - wk * 0.25;
        }
        const gloss = ridge * 18;
        r = clamp(r + gloss, 0, 255);
        g = clamp(g + gloss, 0, 255);
        b = clamp(b + gloss * 0.95, 0, 255);
      }

      dst[outIdx] = r;
      dst[outIdx + 1] = g;
      dst[outIdx + 2] = b;
      dst[outIdx + 3] = a;
    }
  }

  const rwTex = px1 - px0 + 1;
  const rhTex = py1 - py0 + 1;
  res.smearCtx.putImageData(res.smearImageData, 0, 0, px0, py0, rwTex, rhTex);

  const texToScene = SCENE_WIDTH / SMEAR_TEX_W; // 2
  return {
    rx0: px0 * texToScene,
    ry0: py0 * texToScene,
    rw: rwTex * texToScene,
    rh: rhTex * texToScene,
  };
}

/**
 * Renders the animated milk surface flow & absorption pulses onto the offscreen flow buffer,
 * strictly masked inside the lettering alpha silhouette ('source-atop').
 */
function renderFlowingLettering(
  ctx: CanvasRenderingContext2D,
  sim: MilkSimulationState,
  res: MilkRenderResources
): void {
  const dirty = renderSmearDirtyRect(sim, res);

  // Build pure-highlight flowing sheen layer in flowBuffer (0.5x = 768x512)
  const fw = res.flowBuffer.width;
  const fh = res.flowBuffer.height;
  const fctx = res.flowBuffer.getContext('2d')!;
  fctx.clearRect(0, 0, fw, fh);

  fctx.save();
  fctx.scale(0.5, 0.5);
  fctx.globalCompositeOperation = 'source-over';

  // 1. Slow continuous downward creamy sheen waves (suggesting thick flowing liquid)
  const t = sim.time;
  for (let band = 0; band < 3; band++) {
    const speed = 28 + band * 11;
    const cycleY = ((t * speed + band * 340) % (SCENE_HEIGHT + 280)) - 140;
    const slant = Math.sin(t * 0.45 + band * 1.7) * 55;
    const grad = fctx.createLinearGradient(0, cycleY - 95, slant, cycleY + 95);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.12)');
    grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.16)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    fctx.fillStyle = grad;
    fctx.fillRect(0, cycleY - 105, SCENE_WIDTH, 210);
  }

  // 2. Subtle pooling highlight near active gathering/stretching anchors
  for (const drip of sim.drips) {
    if (drip.phase === 'gathering' || drip.phase === 'stretching') {
      const strength =
        drip.phase === 'gathering' ? drip.progress * 0.2 : 0.2 * (1 - drip.progress * 0.5);
      const r = drip.config.radius * 2.2;
      const g = fctx.createRadialGradient(
        drip.config.x - r * 0.2,
        drip.config.y - r * 0.4,
        2,
        drip.config.x,
        drip.config.y - r * 0.2,
        r
      );
      g.addColorStop(0, `rgba(255, 255, 255, ${strength})`);
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      fctx.fillStyle = g;
      fctx.beginPath();
      fctx.arc(drip.config.x, drip.config.y - r * 0.2, r, 0, Math.PI * 2);
      fctx.fill();
    }
  }

  // 3. Soft cream absorption ripples where upper droplets land on lower letters
  for (const pulse of sim.absorptions) {
    const p = clamp(pulse.age / pulse.duration, 0, 1);
    const ringR = pulse.radius * (0.8 + p * 2.6);
    const alpha = (1 - p) * 0.32;
    const g = fctx.createRadialGradient(pulse.x, pulse.y, ringR * 0.35, pulse.x, pulse.y, ringR);
    g.addColorStop(0, 'rgba(255, 255, 255, 0)');
    g.addColorStop(0.65, `rgba(255, 255, 255, ${alpha})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    fctx.fillStyle = g;
    fctx.beginPath();
    fctx.ellipse(pulse.x, pulse.y + 4, ringR, ringR * 0.55, 0, 0, Math.PI * 2);
    fctx.fill();
  }

  fctx.restore();

  // Mask sheen strictly to live letter silhouette (letterCanvas outside dirty + smearCanvas inside dirty)
  fctx.globalCompositeOperation = 'destination-in';
  if (!dirty) {
    fctx.drawImage(res.letterCanvas, 0, 0, fw, fh);
  } else {
    const sx = dirty.rx0 * 0.5;
    const sy = dirty.ry0 * 0.5;
    const sw = dirty.rw * 0.5;
    const sh = dirty.rh * 0.5;

    fctx.save();
    fctx.beginPath();
    fctx.rect(0, 0, fw, fh);
    fctx.rect(sx, sy, sw, sh);
    fctx.clip('evenodd');
    fctx.drawImage(res.letterCanvas, 0, 0, fw, fh);
    fctx.restore();

    fctx.save();
    fctx.beginPath();
    fctx.rect(sx, sy, sw, sh);
    fctx.clip();
    fctx.drawImage(res.smearCanvas, sx, sy, sw, sh, sx, sy, sw, sh);
    fctx.restore();
  }
  fctx.globalCompositeOperation = 'source-over';

  if (!dirty) {
    // Untouched state: draw full-resolution sculpted lettering & flow sheen directly
    ctx.drawImage(res.shadowedLetterCanvas, 0, 0);
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.drawImage(res.flowBuffer, 0, 0, SCENE_WIDTH, SCENE_HEIGHT);
    ctx.restore();
  } else {
    // Composite on integer-aligned 1536x1024 offscreen buffer -> ZERO subpixel clip seams!
    const shX = Math.floor(dirty.rx0 / 8);
    const shY = Math.floor(dirty.ry0 / 8);
    const shW = Math.max(1, Math.ceil(dirty.rw / 8));
    const shH = Math.max(1, Math.ceil(dirty.rh / 8));
    const shCtx = res.smearShadowCtx;
    shCtx.clearRect(shX, shY, shW, shH);
    shCtx.globalCompositeOperation = 'source-over';
    shCtx.drawImage(
      res.smearCanvas,
      dirty.rx0 * 0.5,
      dirty.ry0 * 0.5,
      dirty.rw * 0.5,
      dirty.rh * 0.5,
      shX,
      shY,
      shW,
      shH
    );
    shCtx.globalCompositeOperation = 'source-in';
    shCtx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    shCtx.fillRect(shX, shY, shW, shH);
    shCtx.globalCompositeOperation = 'source-over';

    const cCtx = res.compositeCtx;
    cCtx.clearRect(0, 0, SCENE_WIDTH, SCENE_HEIGHT);
    cCtx.drawImage(res.shadowedLetterCanvas, 0, 0);
    // Exact integer clear of dirty rectangle on 1:1 grid (eliminates 1px anti-aliased clip line)
    cCtx.clearRect(dirty.rx0, dirty.ry0, dirty.rw, dirty.rh);

    cCtx.save();
    cCtx.beginPath();
    cCtx.rect(dirty.rx0, dirty.ry0, dirty.rw, dirty.rh);
    cCtx.clip();
    cCtx.imageSmoothingEnabled = true;
    cCtx.imageSmoothingQuality = 'high';
    cCtx.drawImage(
      res.smearShadowCanvas,
      shX,
      shY,
      shW,
      shH,
      dirty.rx0,
      dirty.ry0 + 6,
      dirty.rw,
      dirty.rh
    );
    cCtx.drawImage(
      res.smearCanvas,
      dirty.rx0 * 0.5,
      dirty.ry0 * 0.5,
      dirty.rw * 0.5,
      dirty.rh * 0.5,
      dirty.rx0,
      dirty.ry0,
      dirty.rw,
      dirty.rh
    );
    cCtx.restore();

    ctx.drawImage(res.compositeCanvas, 0, 0);
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.drawImage(res.flowBuffer, 0, 0, SCENE_WIDTH, SCENE_HEIGHT);
    ctx.restore();
  }

  // Render curved viscous smear wisps & shed/sliding milk droplets
  for (const st of sim.smearStreaks) {
    drawSmearStreak(ctx, st);
  }
  for (const d of sim.smearDroplets) {
    drawSmearedDroplet(ctx, d);
  }
}

/**
 * Renders the full live frame of the liquid milk typography & interactive pool.
 */
export function renderMilkScene(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  sim: MilkSimulationState,
  res: MilkRenderResources
): void {
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  const scale = Math.min(canvasWidth / SCENE_WIDTH, canvasHeight / SCENE_HEIGHT);
  const offsetX = (canvasWidth - SCENE_WIDTH * scale) * 0.5;
  const offsetY = (canvasHeight - SCENE_HEIGHT * scale) * 0.5;

  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  // 1. Subtle soft ground shadow under the milk pool for depth over non-black backgrounds
  const poolShadow = ctx.createRadialGradient(
    POOL_CENTER_X,
    POOL_CENTER_Y + 8,
    POOL_RADIUS_X * 0.3,
    POOL_CENTER_X,
    POOL_CENTER_Y + 8,
    POOL_RADIUS_X * 1.04
  );
  poolShadow.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
  poolShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.save();
  ctx.translate(POOL_CENTER_X, POOL_CENTER_Y + 8);
  ctx.scale(1, POOL_RADIUS_Y / POOL_RADIUS_X);
  ctx.translate(-POOL_CENTER_X, -(POOL_CENTER_Y + 8));
  ctx.fillStyle = poolShadow;
  ctx.beginPath();
  ctx.arc(POOL_CENTER_X, POOL_CENTER_Y + 8, POOL_RADIUS_X * 1.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Render interactive shallow milk pool heightfield
  renderPoolImageData(sim, res);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    res.poolCanvas,
    POOL_CENTER_X - POOL_RADIUS_X,
    POOL_CENTER_Y - POOL_RADIUS_Y,
    POOL_RADIUS_X * 2,
    POOL_RADIUS_Y * 2
  );
  ctx.restore();

  // 3. Render flowing milk lettering
  renderFlowingLettering(ctx, sim, res);

  // 4. Render living droplets (accumulation, viscous neck stretch, gravity fall)
  for (const drip of sim.drips) {
    drawDrip(ctx, drip);
  }

  // 5. Render active crown splashes & airborne secondary droplets
  for (const crown of sim.crowns) {
    drawCrownSplash(ctx, crown);
  }
  for (const drop of sim.splashDroplets) {
    drawSplashDroplet(ctx, drop);
  }

  ctx.restore();
}
