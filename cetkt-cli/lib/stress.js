import {
  createInitialSkillState,
  updateSkillState,
  covarianceDiagnostics,
  signServedToken,
  ieltsLengthPenalty,
  applyGroqOmissionGuard,
} from './cetkt.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function runStressSuite(stepsPerRegime = 10_000) {
  const rng = mulberry32(42);
  const regimes = ['all_correct', 'all_incorrect', 'alternating', 'kappa_null_burst', 'speed_guess_burst'];
  const results = [];

  for (const regime of regimes) {
    let state = createInitialSkillState(1_700_000_000_000);
    let nowMs = 1_700_000_000_000;
    let nanCount = 0;
    let nonPdCount = 0;
    let nullFreezeViolations = 0;
    let brierSum = 0;

    // 10-bin ECE accumulators
    const binCorrect = new Array(10).fill(0);
    const binProb = new Array(10).fill(0);
    const binCount = new Array(10).fill(0);

    for (let i = 0; i < stepsPerRegime; i++) {
      nowMs += Math.floor(rng() * 3_600_000) + 5_000;
      const modality = rng() < 0.25 ? 'Writing' : 'MC';
      const difficulty = (rng() - 0.5) * 3.0;

      let correct = true;
      let kappa = rng() < 0.7 ? (rng() < 0.5 ? 0.9 : 0.4) : null;
      let overrideRtMs = 1200 + Math.floor(rng() * 8000);

      if (regime === 'all_correct') correct = true;
      else if (regime === 'all_incorrect') correct = false;
      else if (regime === 'alternating') correct = i % 2 === 0;
      else if (regime === 'kappa_null_burst') {
        correct = rng() < 0.7;
        kappa = null;
      } else if (regime === 'speed_guess_burst') {
        correct = rng() < 0.25;
        overrideRtMs = 120; // <= 300ms triggers speed_guess
      }

      const prevC = state.c;
      const prevCalT = state.t_last_cal_ms;

      const { nextState, diagnostics } = updateSkillState(state, {
        nowMs,
        modality,
        difficulty,
        correct,
        kappa,
        overrideRtMs,
        wordCount: modality === 'Writing' ? 220 + Math.floor(rng() * 60) : undefined,
      });

      // Check NaN/Infinity
      const vals = [
        nextState.mu_r,
        nextState.mu_p,
        nextState.sigma_rr,
        nextState.sigma_pp,
        nextState.sigma_rp,
        nextState.c,
      ];
      if (vals.some((v) => !Number.isFinite(v))) nanCount++;

      // Check PSD
      const cov = covarianceDiagnostics(nextState);
      if (!cov.isPD) nonPdCount++;

      // Check Null-Freeze invariant
      if (kappa === null && (nextState.c !== prevC || nextState.t_last_cal_ms !== prevCalT)) {
        nullFreezeViolations++;
      }

      const y = correct ? 1 : 0;
      const p = diagnostics.pPred;
      brierSum += (y - p) ** 2;
      const bin = Math.min(9, Math.floor(p * 10));
      binCorrect[bin] += y;
      binProb[bin] += p;
      binCount[bin] += 1;

      state = nextState;
    }

    let ece = 0;
    for (let b = 0; b < 10; b++) {
      if (binCount[b] > 0) {
        ece += (binCount[b] / stepsPerRegime) * Math.abs(binCorrect[b] / binCount[b] - binProb[b] / binCount[b]);
      }
    }

    results.push({
      regime,
      steps: stepsPerRegime,
      nanCount,
      nonPdCount,
      nullFreezeViolations,
      brier: brierSum / stepsPerRegime,
      ece,
      finalMuR: state.mu_r,
      finalMuP: state.mu_p,
      finalC: state.c,
      passed: nanCount === 0 && nonPdCount === 0 && nullFreezeViolations === 0,
    });
  }

  // Extra unit invariant checks (Fix 4 & Fix 5)
  const cliffDelta = Math.abs(ieltsLengthPenalty(250) - ieltsLengthPenalty(249));
  const omissionCheck = applyGroqOmissionGuard({
    errorsCount: 0,
    grammarScore: 5.0,
    wordCount: 100,
    kappa: 1.0,
    wKappa: 1.0,
  });
  const token = signServedToken('test_item', 1000);
  const invariants = {
    ieltsCliffSmooth: cliffDelta < 2.5e-4,
    cliffDelta,
    ielts250Exact: ieltsLengthPenalty(250) === 1.0,
    omissionTriggered: omissionCheck.triggered && omissionCheck.wKappa === 0.5 && omissionCheck.kappa < 1.0,
    hmacTokenIssued: typeof token === 'string' && token.includes('.'),
  };

  return { results, invariants };
}
