import React, { useEffect, useRef } from 'react';

const OMEGA_A = (Math.PI * 2) / 14200;
const OMEGA_B = (Math.PI * 2) / 15800;
const OMEGA_C = (Math.PI * 2) / 12600;
const STATIC_FRAME_MS = 4200;

function readTokens() {
  const styles = getComputedStyle(document.documentElement);
  const read = (name) => styles.getPropertyValue(name).trim();
  return {
    paper: read('--color-paper'),
    light: read('--color-light'),
    shade: read('--color-shade'),
    shade2: read('--color-shade-2'),
    spec1: read('--spec-1'),
    spec3: read('--spec-3'),
  };
}

function traceSmoothCurve(ctx, points) {
  if (points.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i += 1) {
    const midX = (points[i].x + points[i + 1].x) * 0.5;
    const midY = (points[i].y + points[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
}

function strokeCausticRibbon(ctx, points, tokens, intensity, withWarmCusp) {
  if (points.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft aqua pool refraction envelope around the caustic ridge
  if (tokens.shade) {
    traceSmoothCurve(ctx, points);
    ctx.strokeStyle = tokens.shade;
    ctx.lineWidth = 18;
    ctx.globalAlpha = 0.08 + intensity * 0.06;
    ctx.stroke();
  }

  // Subtle aqua chromatic dispersion offset
  if (tokens.spec3) {
    ctx.save();
    ctx.translate(-1.6, -1.1);
    traceSmoothCurve(ctx, points);
    ctx.strokeStyle = tokens.spec3;
    ctx.lineWidth = 1.45;
    ctx.globalAlpha = 0.14 + intensity * 0.12;
    ctx.stroke();
    ctx.restore();
  }

  // Tiny warm dispersion edge only at bright high-curvature caustic cusps
  if (withWarmCusp && tokens.spec1 && points.length >= 3) {
    const mid = Math.floor(points.length * 0.5);
    const cuspSlice = points.slice(Math.max(0, mid - 1), Math.min(points.length, mid + 2));
    ctx.save();
    ctx.translate(1.5, 1.0);
    traceSmoothCurve(ctx, cuspSlice);
    ctx.strokeStyle = tokens.spec1;
    ctx.lineWidth = 1.15;
    ctx.globalAlpha = 0.12 + intensity * 0.1;
    ctx.stroke();
    ctx.restore();
  }

  // Translucent optical bloom + crisp sunlit filament crest
  if (tokens.light) {
    traceSmoothCurve(ctx, points);
    ctx.strokeStyle = tokens.light;
    ctx.lineWidth = 4.4;
    ctx.globalAlpha = 0.28 + intensity * 0.18;
    ctx.stroke();

    traceSmoothCurve(ctx, points);
    ctx.strokeStyle = tokens.light;
    ctx.lineWidth = 1.55;
    ctx.globalAlpha = 0.66 + intensity * 0.26;
    ctx.stroke();
  }

  ctx.restore();
}

export default function CausticCanvas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;
    let isVisible = true;
    let isDocumentVisible = !document.hidden;
    let rafId = 0;
    let width = 0;
    let height = 0;

    const tokens = readTokens();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (timeMs) => {
      if (!width || !height) return;
      ctx.clearRect(0, 0, width, height);

      const tA = timeMs * OMEGA_A;
      const tB = timeMs * OMEGA_B;
      const tC = timeMs * OMEGA_C;

      const cols = 7;
      const rows = 5;
      const startX = width * (width < 768 ? 0.12 : 0.26);
      const spanX = width * (width < 768 ? 0.96 : 0.86);
      const startY = -height * 0.08;
      const spanY = height * 1.16;
      const ampX = Math.max(18, width * 0.038);
      const ampY = Math.max(18, height * 0.048);

      const nodes = [];
      for (let r = 0; r < rows; r += 1) {
        const row = [];
        const v = r / (rows - 1);
        for (let c = 0; c < cols; c += 1) {
          const u = c / (cols - 1);
          const seed = c * 1.73 + r * 2.41;
          const wave1 = Math.sin(u * 4.1 + v * 2.2 + tA + seed * 0.45);
          const wave2 = Math.cos(u * 2.5 - v * 3.7 + tB + seed * 0.35);
          const wave3 = Math.sin((u + v) * 3.2 - tC + seed * 0.6);

          // Gentle diagonal optical shear mimics angled sunlight through rippled water
          const shearX = (v - 0.5) * width * 0.06;
          const x = startX + u * spanX + shearX + wave1 * ampX + wave3 * (ampX * 0.45);
          const y = startY + v * spanY + wave2 * ampY - wave3 * (ampY * 0.4);
          const energy = 0.5 + 0.5 * Math.sin(u * 4.8 + v * 3.1 + tA * 1.05 + seed);

          row.push({ x, y, energy });
        }
        nodes.push(row);
      }

      // 1. Primary longitudinal caustic ribbons
      for (let r = 0; r < rows; r += 1) {
        const ribbon = nodes[r];
        const energy = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(tB + r * 1.3));
        strokeCausticRibbon(ctx, ribbon, tokens, energy, r % 2 === 1);
      }

      // 2. Intersecting transverse glass/water wave filaments
      for (let c = 1; c < cols; c += 1) {
        const ribbon = [];
        for (let r = 0; r < rows; r += 1) {
          ribbon.push(nodes[r][c]);
        }
        const energy = 0.35 + 0.65 * (0.5 + 0.5 * Math.cos(tA + c * 1.1));
        strokeCausticRibbon(ctx, ribbon, tokens, energy * 0.85, c % 3 === 1);
      }

      // 3. Diagonal caustic interference arcs bridging neighboring optical cells
      for (let r = 0; r < rows - 1; r += 1) {
        for (let c = 1; c < cols - 1; c += 2) {
          const a = nodes[r][c];
          const b = nodes[r + 1][c + 1];
          const ctrlX = (a.x + b.x) * 0.5 + Math.sin(tC + r + c) * (ampX * 0.85);
          const ctrlY = (a.y + b.y) * 0.5 + Math.cos(tB - r + c) * (ampY * 0.75);
          const arcPoints = [a, { x: ctrlX, y: ctrlY }, b];
          strokeCausticRibbon(ctx, arcPoints, tokens, a.energy * 0.75, false);
        }
      }

      // 4. Crisp focal caustic cusp pearls at converging wave intersections
      for (let r = 1; r < rows - 1; r += 1) {
        for (let c = 2; c < cols - 1; c += 1) {
          const node = nodes[r][c];
          if (node.energy < 0.45) continue;
          const radius = 14 + node.energy * 18;
          const glint = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, radius);
          if (tokens.light) {
            glint.addColorStop(0, tokens.light);
          }
          if (tokens.shade) {
            glint.addColorStop(0.45, tokens.shade);
          }
          glint.addColorStop(1, 'transparent');

          ctx.save();
          ctx.globalAlpha = 0.24 + node.energy * 0.22;
          ctx.fillStyle = glint;
          ctx.beginPath();
          ctx.arc(node.x, node.y, radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 5. Smooth fade toward clean sunlit plaster (--color-paper) on the left
      // so hero headline and calibration copy stay sharp and effortless to read
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      const fadeStart = width < 768 ? width * 0.04 : width * 0.22;
      const fadeEnd = width < 768 ? width * 0.44 : width * 0.58;
      const fadeGrad = ctx.createLinearGradient(fadeStart, 0, fadeEnd, height * 0.16);
      const maskSolid = tokens.paper || tokens.light;
      if (maskSolid) {
        fadeGrad.addColorStop(0, maskSolid);
        fadeGrad.addColorStop(0.42, maskSolid);
      }
      fadeGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = fadeGrad;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    };

    const tick = (now) => {
      if (!isVisible || !isDocumentVisible || reducedMotion) return;
      drawFrame(now);
      rafId = window.requestAnimationFrame(tick);
    };

    const startOrStop = () => {
      window.cancelAnimationFrame(rafId);
      if (reducedMotion) {
        drawFrame(STATIC_FRAME_MS);
        return;
      }
      if (isVisible && isDocumentVisible) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    resize();
    startOrStop();

    const resizeObserver = new ResizeObserver(() => {
      resize();
      if (reducedMotion || !isVisible || !isDocumentVisible) {
        drawFrame(STATIC_FRAME_MS);
      }
    });
    resizeObserver.observe(canvas);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = Boolean(entries[0]?.isIntersecting);
        startOrStop();
      },
      { threshold: 0.01 }
    );
    intersectionObserver.observe(canvas);

    const handleVisibilityChange = () => {
      isDocumentVisible = !document.hidden;
      startOrStop();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const handleMotionChange = (event) => {
      reducedMotion = event.matches;
      startOrStop();
    };
    motionQuery.addEventListener('change', handleMotionChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      motionQuery.removeEventListener('change', handleMotionChange);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" />;
}
