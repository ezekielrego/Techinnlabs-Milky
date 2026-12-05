import React, { useEffect, useRef, useState } from 'react';
import milkLetteringUrl from '../assets/milk-lettering.webp';
import {
  POOL_CENTER_X,
  POOL_CENTER_Y,
  SCENE_HEIGHT,
  SCENE_WIDTH,
  applyLetterSmear,
  applyPoolPointerWake,
  clamp,
  computePoolEnergy,
  computeSmearEnergy,
  createMilkSimulation,
  handlePoolClick,
  hasLetterMilkAt,
  isPointInPool,
  stepMilkSimulation,
  triggerPoolSplash,
} from '../lib/milkPhysics';
import {
  MilkRenderResources,
  createMilkRenderResources,
  renderMilkScene,
} from '../lib/milkRenderer';

export interface LiquidMilkTypographyProps {
  /** Optional className for container sizing & placement over any website background. */
  className?: string;
  /** Optional override for reduced-motion mode; defaults to OS prefers-reduced-motion. */
  reducedMotion?: boolean;
  /** Accessible label describing the typography artwork. */
  ariaLabel?: string;
}

export const LiquidMilkTypography: React.FC<LiquidMilkTypographyProps> = ({
  className = '',
  reducedMotion: reducedMotionProp,
  ariaLabel = 'Useful software. Built differently. techinnlabs',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [osReducedMotion, setOsReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [imageReady, setImageReady] = useState(false);

  const effectiveReducedMotion = reducedMotionProp ?? osReducedMotion;

  const simRef = useRef(createMilkSimulation());
  const resourcesRef = useRef<MilkRenderResources | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const lastSmearPointerRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const activeDragTypeRef = useRef<'pool' | 'letter' | null>(null);
  const touchSmearingRef = useRef(false);
  const isOverPoolRef = useRef(false);
  const isVisibleRef = useRef(true);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setOsReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Load sculpted transparent milk lettering texture once and populate smear mask
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (cancelled) return;
      const res = createMilkRenderResources(img);
      resourcesRef.current = res;
      simRef.current.smear.letterMask.set(res.letterMask);
      setImageReady(true);
    };
    img.src = milkLetteringUrl;
    return () => {
      cancelled = true;
    };
  }, []);

  // Observe visibility so offscreen animation pauses cleanly
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        isVisibleRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const clientToScene = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const scale = Math.min(rect.width / SCENE_WIDTH, rect.height / SCENE_HEIGHT);
    const offsetX = (rect.width - SCENE_WIDTH * scale) * 0.5;
    const offsetY = (rect.height - SCENE_HEIGHT * scale) * 0.5;

    const localX = clientX - rect.left;
    const localY = clientY - rect.top;

    return {
      x: (localX - offsetX) / scale,
      y: (localY - offsetY) / scale,
    };
  };

  // Prevent browser page-scroll ONLY when a finger swipe begins on the milk lettering
  useEffect(() => {
    if (!imageReady || effectiveReducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        touchSmearingRef.current = false;
        return;
      }
      const touch = e.touches[0];
      const pt = clientToScene(touch.clientX, touch.clientY);
      if (!pt) {
        touchSmearingRef.current = false;
        return;
      }
      touchSmearingRef.current =
        !isPointInPool(pt.x, pt.y) && hasLetterMilkAt(simRef.current, pt.x, pt.y, 44);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (touchSmearingRef.current && e.touches.length === 1) {
        e.preventDefault();
      }
    };

    const onTouchEnd = () => {
      touchSmearingRef.current = false;
    };

    canvas.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd, { passive: true });
    canvas.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEnd);
      canvas.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [imageReady, effectiveReducedMotion]);

  // Main animation & resize loop (or static render for reduced motion)
  useEffect(() => {
    if (!imageReady) return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    const res = resourcesRef.current;
    if (!canvas || !container || !res) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let canvasCssWidth = 0;
    let canvasCssHeight = 0;
    let dpr = 1;

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const maxDpr = 1.5;
      dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      canvasCssWidth = rect.width;
      canvasCssHeight = rect.height;
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    syncCanvasSize();

    const drawStaticFrame = () => {
      const staticSim = createMilkSimulation(20261205, res.letterMask);
      // Poise a gentle central splash & calm concentric pool ripples for the static fallback
      triggerPoolSplash(staticSim, POOL_CENTER_X, POOL_CENTER_Y, 0.72);
      for (let i = 0; i < 16; i++) {
        stepMilkSimulation(staticSim, 1 / 60);
      }
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderMilkScene(ctx, canvasCssWidth, canvasCssHeight, staticSim, res);
      ctx.restore();
      container.dataset.motionMode = 'reduced';
      container.dataset.activeCrowns = String(staticSim.crowns.length);
      container.dataset.poolEnergy = computePoolEnergy(staticSim.pool).toFixed(2);
      container.dataset.smearActive = 'false';
      container.dataset.smearEnergy = '0.00';
    };

    const resizeObserver = new ResizeObserver(() => {
      syncCanvasSize();
      if (effectiveReducedMotion) {
        drawStaticFrame();
      }
    });
    resizeObserver.observe(container);

    if (effectiveReducedMotion) {
      drawStaticFrame();
      return () => {
        resizeObserver.disconnect();
      };
    }

    container.dataset.motionMode = 'animated';
    container.dataset.smearActive = String(simRef.current.smear.active);
    container.dataset.smearEnergy = computeSmearEnergy(simRef.current.smear).toFixed(2);

    let rafId = 0;
    let lastTimestamp = performance.now();
    let lastDatasetSync = 0;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);

      if (document.hidden || !isVisibleRef.current || canvasCssWidth <= 0) {
        lastTimestamp = now;
        return;
      }

      const elapsed = Math.min((now - lastTimestamp) / 1000, 0.12);
      lastTimestamp = now;

      const sim = simRef.current;
      if (elapsed > 0.04) {
        const substeps = Math.min(3, Math.ceil(elapsed / 0.04));
        const subDt = elapsed / substeps;
        for (let s = 0; s < substeps; s++) {
          stepMilkSimulation(sim, subDt);
        }
      } else {
        stepMilkSimulation(sim, elapsed);
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderMilkScene(ctx, canvasCssWidth, canvasCssHeight, sim, res);
      ctx.restore();

      if (now - lastDatasetSync > 120) {
        lastDatasetSync = now;
        container.dataset.activeCrowns = String(sim.crowns.length);
        container.dataset.poolEnergy = computePoolEnergy(sim.pool).toFixed(2);
        container.dataset.smearActive = String(sim.smear.active);
        container.dataset.smearEnergy = computeSmearEnergy(sim.smear).toFixed(2);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
    };
  }, [imageReady, effectiveReducedMotion]);

  const syncDatasetState = () => {
    const container = containerRef.current;
    if (!container) return;
    const sim = simRef.current;
    container.dataset.activeCrowns = String(sim.crowns.length);
    container.dataset.poolEnergy = computePoolEnergy(sim.pool).toFixed(2);
    container.dataset.smearActive = String(sim.smear.active);
    container.dataset.smearEnergy = computeSmearEnergy(sim.smear).toFixed(2);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (effectiveReducedMotion) return;
    if (e.pointerType !== 'touch' && e.button !== 0) return;

    const pt = clientToScene(e.clientX, e.clientY);
    if (!pt) return;

    if (isPointInPool(pt.x, pt.y)) {
      const splashed = handlePoolClick(simRef.current, pt.x, pt.y);
      if (splashed) syncDatasetState();
      activeDragTypeRef.current = 'pool';
      activePointerIdRef.current = e.pointerId;
      return;
    }

    // Touch requires deliberately starting on/near liquid lettering so empty-area touches still scroll
    if (e.pointerType === 'touch' && !hasLetterMilkAt(simRef.current, pt.x, pt.y, 44)) {
      activeDragTypeRef.current = null;
      activePointerIdRef.current = null;
      lastSmearPointerRef.current = null;
      return;
    }

    activeDragTypeRef.current = 'letter';
    activePointerIdRef.current = e.pointerId;
    lastSmearPointerRef.current = { x: pt.x, y: pt.y, time: performance.now() };

    if (e.pointerType !== 'touch') {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported in synthetic events
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (effectiveReducedMotion) return;
    const pt = clientToScene(e.clientX, e.clientY);
    if (!pt) return;

    const now = performance.now();

    // 1. Touch swipe smearing (requires touch starting on/near lettering so page scrolling stays natural)
    if (e.pointerType === 'touch') {
      if (activeDragTypeRef.current === 'letter' && activePointerIdRef.current === e.pointerId) {
        const prev = lastSmearPointerRef.current;
        if (prev) {
          const dt = Math.max(0.004, (now - prev.time) / 1000);
          const smeared = applyLetterSmear(simRef.current, prev.x, prev.y, pt.x, pt.y, dt);
          if (smeared) syncDatasetState();
        }
        lastSmearPointerRef.current = { x: pt.x, y: pt.y, time: now };
      }
      return;
    }

    // 2. Bottom milk pool cursor wake & pointer cursor feedback
    const inPool = isPointInPool(pt.x, pt.y);
    if (inPool !== isOverPoolRef.current) {
      isOverPoolRef.current = inPool;
      e.currentTarget.style.cursor = inPool ? 'pointer' : 'default';
    }

    if (inPool) {
      lastSmearPointerRef.current = null;
      const prev = lastPointerRef.current;
      let vx = 0;
      let vy = 0;
      if (prev) {
        const dt = Math.max(0.004, (now - prev.time) / 1000);
        vx = (pt.x - prev.x) / dt;
        vy = (pt.y - prev.y) / dt;
      }
      lastPointerRef.current = { x: pt.x, y: pt.y, time: now };
      applyPoolPointerWake(simRef.current, pt.x, pt.y, vx, vy);
      return;
    }

    lastPointerRef.current = null;

    // 3. Mouse/pen hover (and click-drag) directly smears the liquid milk lettering
    const prevSmear = lastSmearPointerRef.current;
    if (prevSmear) {
      const elapsedSec = (now - prevSmear.time) / 1000;
      const jumpDist = Math.hypot(pt.x - prevSmear.x, pt.y - prevSmear.y);
      // Only skip genuine cross-canvas teleports (e.g. re-entering from outside the window)
      if (jumpDist <= 320) {
        const dt = clamp(elapsedSec, 0.004, 0.08);
        const smeared = applyLetterSmear(simRef.current, prevSmear.x, prevSmear.y, pt.x, pt.y, dt);
        if (smeared) {
          syncDatasetState();
        }
      }
    }
    lastSmearPointerRef.current = { x: pt.x, y: pt.y, time: now };
  };

  const endPointerDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current === e.pointerId) {
      if (e.pointerType !== 'touch') {
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore synthetic release errors
        }
      }
      activeDragTypeRef.current = null;
      activePointerIdRef.current = null;
      if (e.pointerType === 'touch') {
        lastSmearPointerRef.current = null;
      }
      touchSmearingRef.current = false;
      e.currentTarget.style.cursor = isOverPoolRef.current ? 'pointer' : 'default';
      syncDatasetState();
    }
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLCanvasElement>) => {
    lastPointerRef.current = null;
    isOverPoolRef.current = false;
    if (activeDragTypeRef.current !== 'letter') {
      lastSmearPointerRef.current = null;
      e.currentTarget.style.cursor = 'default';
    }
  };

  return (
    <div
      ref={containerRef}
      data-testid="liquid-milk-container"
      data-motion-mode={effectiveReducedMotion ? 'reduced' : 'animated'}
      className={`relative w-full h-full select-none ${className}`}
      role="img"
      aria-label={ariaLabel}
    >
      <span className="sr-only">{ariaLabel}</span>

      {!imageReady && (
        <img
          src={milkLetteringUrl}
          alt={ariaLabel}
          className="w-full h-full object-contain pointer-events-none"
          draggable={false}
        />
      )}

      <canvas
        ref={canvasRef}
        data-testid="liquid-milk-canvas"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onPointerDown={handlePointerDown}
        onPointerUp={endPointerDrag}
        onPointerCancel={endPointerDrag}
        className={`block w-full h-full bg-transparent touch-pan-y ${
          imageReady ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
};

export default LiquidMilkTypography;
