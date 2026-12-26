import { useEffect, useState } from 'react';

export default function useCountUp(target, duration = 520, decimals = 0) {
  const numericTarget = Number(target);
  const isValid = Number.isFinite(numericTarget);
  const [value, setValue] = useState(() => (isValid ? numericTarget : 0));

  useEffect(() => {
    if (!isValid || numericTarget === 0) {
      setValue(0);
      return undefined;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion || duration <= 0) {
      setValue(numericTarget);
      return undefined;
    }

    let rafId = 0;
    const startTime = performance.now();
    const factor = 10 ** decimals;

    setValue(0);

    const tick = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      const current = Math.round(numericTarget * eased * factor) / factor;
      setValue(current);

      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [numericTarget, duration, decimals, isValid]);

  return isValid ? value : 0;
}
