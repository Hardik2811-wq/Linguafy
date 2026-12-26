import crypto from 'node:crypto';

// Ephemeral HMAC secret for standalone CLI session (never persisted or exposed)
const SESSION_HMAC_SECRET = crypto.randomBytes(32);

export const SKILLS = [
  'conditionals',
  'tenses',
  'articles',
  'prepositions',
  'modals',
  'passive_voice',
  'vocabulary',
];

export const CONSTANTS = {
  VAR_MIN: 0.05 ** 2,   // 0.0025
  VAR_MAX: 1.5 ** 2,    // 2.25
  RHO_MAX: 0.85,
  P_EPS: 1e-6,
  C_PRIOR: 0.5,
  C_HALF_LIFE_DAYS: 14,
  RT_MIN_MS: 300,
  RT_MAX_MC_MS: 120_000,
  RT_MAX_WRITING_MS: 1_800_000,
  OU_DIFFUSION_PER_DAY: 0.015,
  ZPD_LOW: 0.65,
  ZPD_HIGH: 0.80,
  ZPD_MID: 0.725,
};

export function sigmoid(x) {
  if (x >= 0) {
    const z = Math.exp(-x);
    return 1 / (1 + z);
  }
  const z = Math.exp(x);
  return z / (1 + z);
}

export function clip(val, lo, hi) {
  return Math.max(lo, Math.min(hi, val));
}

export function createInitialSkillState(nowMs = Date.now()) {
  return {
    mu_r: 0.0,       // Receptive mastery logit
    mu_p: -0.25,     // Productive mastery logit (slightly below receptive)
    sigma_rr: 1.0,   // Receptive variance
    sigma_pp: 1.2,   // Productive variance
    sigma_rp: 0.55,  // Cross-modal covariance (rho ~ 0.50)
    c: 0.5,          // Self-awareness / calibration [0, 1]
    t_last_ms: nowMs,
    t_last_cal_ms: null,
    attempts: 0,
    history: [],
  };
}

export function createInitialUserState(nowMs = Date.now()) {
  const skills = {};
  for (const s of SKILLS) {
    skills[s] = createInitialSkillState(nowMs);
  }
  return {
    createdAt: nowMs,
    skills,
    eventLog: [],
  };
}

// Fix 4: HMAC-signed item_served_at token
export function signServedToken(itemId, servedAtMs = Date.now()) {
  const payload = JSON.stringify({ itemId, servedAtMs });
  const b64 = Buffer.from(payload, 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_HMAC_SECRET).update(b64).digest('base64url');
  return `${b64}.${sig}`;
}

export function verifyServedToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return { valid: false, reason: 'missing_or_malformed' };
  }
  const [b64, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_HMAC_SECRET).update(b64).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, reason: 'invalid_hmac' };
  }
  try {
    const parsed = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    return { valid: true, itemId: parsed.itemId, servedAtMs: parsed.servedAtMs };
  } catch {
    return { valid: false, reason: 'bad_payload' };
  }
}

export function computeBoundedRT({ token, activeRtMs, nowMs = Date.now(), modality = 'MC', overrideRtMs = null }) {
  const rtMax = modality === 'Writing' ? CONSTANTS.RT_MAX_WRITING_MS : CONSTANTS.RT_MAX_MC_MS;

  // Allow sandbox simulator to inject explicit RT while still testing the bounding formula
  if (overrideRtMs !== null && Number.isFinite(overrideRtMs)) {
    const rtEff = clip(overrideRtMs, CONSTANTS.RT_MIN_MS, rtMax);
    const speedGuess = rtEff <= CONSTANTS.RT_MIN_MS;
    const winsorized = overrideRtMs > rtMax;
    return {
      validToken: true,
      rt_server: overrideRtMs,
      rt_raw: overrideRtMs,
      rt_eff: rtEff,
      speed_guess: speedGuess,
      winsorized,
      w_mult: speedGuess ? 0.1 : 1.0,
    };
  }

  const verified = verifyServedToken(token);
  if (!verified.valid) {
    return {
      validToken: false,
      reason: verified.reason,
      rt_eff: CONSTANTS.RT_MIN_MS,
      speed_guess: true,
      winsorized: false,
      w_mult: 0.1,
    };
  }

  const rtServer = Math.max(0, nowMs - verified.servedAtMs);
  const safeActive = Number.isFinite(activeRtMs) && activeRtMs >= 0 ? activeRtMs : CONSTANTS.RT_MIN_MS;
  const rtRaw = Math.min(safeActive, rtServer);
  const rtEff = clip(rtRaw, CONSTANTS.RT_MIN_MS, rtMax);
  const speedGuess = rtEff <= CONSTANTS.RT_MIN_MS;
  const winsorized = rtRaw > rtMax;

  return {
    validToken: true,
    rt_server: rtServer,
    rt_raw: rtRaw,
    rt_eff: rtEff,
    speed_guess: speedGuess,
    winsorized,
    w_mult: speedGuess ? 0.1 : 1.0,
  };
}

// Fix 5A: C^1-smooth piecewise quadratic hinge anchored at W = 250
export function ieltsLengthPenalty(wordCount) {
  const W = Math.max(0, Number(wordCount) || 0);
  if (W >= 250) return 1.0;
  return Math.max(0.5, 1.0 - 0.5 * ((250 - W) / 50) ** 2);
}

// Fix 5B: Groq errors[] omission guard
export function applyGroqOmissionGuard({ errorsCount, grammarScore, wordCount, kappa, wKappa = 1.0, alphaBlend = 0.4 }) {
  const W = Math.max(0, Number(wordCount) || 0);
  const triggered = errorsCount === 0 && grammarScore < 7.0 && W >= 30;
  if (!triggered) {
    return { triggered: false, kappa, wKappa };
  }
  const normalizedGrammar = clip(grammarScore / 9.0, 0, 1);
  return {
    triggered: true,
    kappa: alphaBlend * kappa + (1 - alphaBlend) * normalizedGrammar,
    wKappa: 0.5 * wKappa,
  };
}

// Observation Jacobian H_m: MC observes receptive [1, 0]; Writing observes productive [0, 1] (with 0.25 receptive bleed)
export function getObservationJacobian(modality) {
  return modality === 'Writing' ? [0.15, 0.85] : [1.0, 0.0];
}

export function predictCorrectProb(skillState, difficultyB, modality = 'MC') {
  const H = getObservationJacobian(modality);
  const logit = H[0] * skillState.mu_r + H[1] * skillState.mu_p - difficultyB;
  return clip(sigmoid(logit), CONSTANTS.P_EPS, 1 - CONSTANTS.P_EPS);
}

export function computeEIG(skillState, difficultyB, modality = 'MC') {
  const p = predictCorrectProb(skillState, difficultyB, modality);
  const I = p * (1 - p);
  const H = getObservationJacobian(modality);
  // H * Sigma * H^T
  const hSigmaHT =
    H[0] * H[0] * skillState.sigma_rr +
    2 * H[0] * H[1] * skillState.sigma_rp +
    H[1] * H[1] * skillState.sigma_pp;
  return 0.5 * Math.log(1 + I * hSigmaHT);
}

// Fix 6: Constrained ZPD Item Selection p in [0.65, 0.80] maximizing EIG
export function selectZPDItem(skillState, candidateItems, modality = 'MC', recentIds = []) {
  const recentSet = new Set(recentIds);
  const pool = candidateItems.filter((it) => !recentSet.has(it.id));
  const candidates = pool.length > 0 ? pool : candidateItems;

  const scored = candidates.map((item) => {
    const p = predictCorrectProb(skillState, item.difficulty, modality);
    const eig = computeEIG(skillState, item.difficulty, modality);
    return { item, p, eig, inZpd: p >= CONSTANTS.ZPD_LOW && p <= CONSTANTS.ZPD_HIGH };
  });

  const zpdPool = scored.filter((x) => x.inZpd);
  if (zpdPool.length > 0) {
    zpdPool.sort((a, b) => b.eig - a.eig);
    return { ...zpdPool[0], fallback: false };
  }

  // Fallback: closest to midpoint 0.725
  scored.sort((a, b) => Math.abs(a.p - CONSTANTS.ZPD_MID) - Math.abs(b.p - CONSTANTS.ZPD_MID));
  return { ...scored[0], fallback: true };
}

// Matrix diagnostics for Fix 1 & Fix 7
export function covarianceDiagnostics(s) {
  const det = s.sigma_rr * s.sigma_pp - s.sigma_rp * s.sigma_rp;
  const trace = s.sigma_rr + s.sigma_pp;
  const disc = Math.sqrt(Math.max(0, (s.sigma_rr - s.sigma_pp) ** 2 + 4 * s.sigma_rp ** 2));
  const lambdaMin = 0.5 * (trace - disc);
  const lambdaMax = 0.5 * (trace + disc);
  const rho = s.sigma_rp / Math.sqrt(s.sigma_rr * s.sigma_pp);
  return { det, trace, lambdaMin, lambdaMax, rho, isPD: lambdaMin > 0 && det > 0 };
}

/**
 * Core CET-KT State Update implementing Fixes 1, 2, 4, 5
 */
export function updateSkillState(prevState, event) {
  const nowMs = event.nowMs ?? Date.now();
  const modality = event.modality ?? 'MC'; // 'MC' | 'Writing'
  const difficultyB = event.difficulty ?? 0.0;
  const y = clip(event.correct ? 1.0 : (event.score ?? 0.0), 0, 1);
  const kappa = event.kappa === undefined ? null : event.kappa; // null or [0, 1]
  const baseWeight = modality === 'Writing' ? 1.85 : 1.0;

  // 1. Temporal uncertainty growth (OU-style diffusion)
  const dtDays = Math.max(0, (nowMs - (prevState.t_last_ms ?? nowMs)) / 86_400_000);
  const q = CONSTANTS.OU_DIFFUSION_PER_DAY * dtDays;
  const s_rr_prior = clip(prevState.sigma_rr + q, CONSTANTS.VAR_MIN, CONSTANTS.VAR_MAX);
  const s_pp_prior = clip(prevState.sigma_pp + q * 1.2, CONSTANTS.VAR_MIN, CONSTANTS.VAR_MAX);
  const rho_prior = clip(prevState.sigma_rp / Math.sqrt(s_rr_prior * s_pp_prior), -CONSTANTS.RHO_MAX, CONSTANTS.RHO_MAX);
  const s_rp_prior = rho_prior * Math.sqrt(s_rr_prior * s_pp_prior);

  // 2. RT Bounding (Fix 4)
  const rtInfo = computeBoundedRT({
    token: event.servedToken,
    activeRtMs: event.activeRtMs,
    nowMs,
    modality,
    overrideRtMs: event.overrideRtMs ?? null,
  });

  // 3. Writing length penalty & Groq omission guard (Fix 5)
  let lengthPenalty = 1.0;
  let omissionInfo = { triggered: false, kappa, wKappa: 1.0 };
  if (modality === 'Writing' && event.wordCount !== undefined) {
    lengthPenalty = ieltsLengthPenalty(event.wordCount);
    if (kappa !== null && event.errorsCount !== undefined && event.grammarScore !== undefined) {
      omissionInfo = applyGroqOmissionGuard({
        errorsCount: event.errorsCount,
        grammarScore: event.grammarScore,
        wordCount: event.wordCount,
        kappa,
        wKappa: 1.0,
      });
    }
  }

  const wEff = baseWeight * rtInfo.w_mult * lengthPenalty;

  // 4. Predicted probability & Clamped Fisher Information (Fix 1)
  const H = getObservationJacobian(modality);
  const pPred = predictCorrectProb(prevState, difficultyB, modality);
  const pClip = clip(pPred, CONSTANTS.P_EPS, 1 - CONSTANTS.P_EPS);
  const I_t = pClip * (1 - pClip);
  const I_inv = 1 / I_t;

  // Innovation variance S = H * Sigma_prior * H^T + I_t^{-1} / wEff
  const obsVar = I_inv / Math.max(0.05, wEff);
  const hSigma0 = H[0] * s_rr_prior + H[1] * s_rp_prior;
  const hSigma1 = H[0] * s_rp_prior + H[1] * s_pp_prior;
  const S_t = H[0] * hSigma0 + H[1] * hSigma1 + obsVar;

  // Kalman gain K = Sigma_prior * H^T / S_t
  const K0 = hSigma0 / S_t;
  const K1 = hSigma1 / S_t;

  // Mean update
  const innovation = y - pClip;
  const mu_r_new = clip(prevState.mu_r + K0 * innovation, -4.0, 4.0);
  const mu_p_new = clip(prevState.mu_p + K1 * innovation, -4.0, 4.0);

  // 5. Joseph-Form EKF Covariance Update: (I - K H) Sigma_prior (I - K H)^T + K obsVar K^T
  const A00 = 1 - K0 * H[0];
  const A01 = -K0 * H[1];
  const A10 = -K1 * H[0];
  const A11 = 1 - K1 * H[1];

  // B = A * Sigma_prior
  const B00 = A00 * s_rr_prior + A01 * s_rp_prior;
  const B01 = A00 * s_rp_prior + A01 * s_pp_prior;
  const B10 = A10 * s_rr_prior + A11 * s_rp_prior;
  const B11 = A10 * s_rp_prior + A11 * s_pp_prior;

  // Raw = B * A^T + K * obsVar * K^T
  const raw00 = B00 * A00 + B01 * A01 + K0 * obsVar * K0;
  const raw01 = B00 * A10 + B01 * A11 + K0 * obsVar * K1;
  const raw10 = B10 * A00 + B11 * A01 + K1 * obsVar * K0;
  const raw11 = B10 * A10 + B11 * A11 + K1 * obsVar * K1;

  // Symmetrize & clamp variances, then clamp rho and reconstruct off-diagonal
  const sym01 = 0.5 * (raw01 + raw10);
  const sigma_rr_new = clip(raw00, CONSTANTS.VAR_MIN, CONSTANTS.VAR_MAX);
  const sigma_pp_new = clip(raw11, CONSTANTS.VAR_MIN, CONSTANTS.VAR_MAX);
  const rho_raw = sym01 / Math.sqrt(sigma_rr_new * sigma_pp_new);
  const rho_new = clip(rho_raw, -CONSTANTS.RHO_MAX, CONSTANTS.RHO_MAX);
  const sigma_rp_new = rho_new * Math.sqrt(sigma_rr_new * sigma_pp_new);

  // 6. Calibration c_{u,k} Null-Freeze & Wall-Clock Decay (Fix 2)
  let c_new = prevState.c;
  let t_last_cal_new = prevState.t_last_cal_ms;
  let calNote = 'null-freeze (no-op)';

  const effKappa = omissionInfo.kappa;
  if (effKappa !== null && Number.isFinite(effKappa)) {
    let c_prior = prevState.c;
    if (prevState.t_last_cal_ms !== null) {
      const dtCalDays = Math.max(0, (nowMs - prevState.t_last_cal_ms) / 86_400_000);
      const lambdaCal = Math.LN2 / CONSTANTS.C_HALF_LIFE_DAYS;
      c_prior = CONSTANTS.C_PRIOR + (prevState.c - CONSTANTS.C_PRIOR) * Math.exp(-lambdaCal * dtCalDays);
    }
    // Calibration alignment: 1 - |y - effKappa|
    const alignment = 1 - Math.abs(y - clip(effKappa, 0, 1));
    const calStep = 0.25 * omissionInfo.wKappa * rtInfo.w_mult;
    c_new = clip((1 - calStep) * c_prior + calStep * alignment, 0, 1);
    t_last_cal_new = nowMs;
    calNote = `updated (align=${alignment.toFixed(2)})`;
  }

  const nextState = {
    mu_r: mu_r_new,
    mu_p: mu_p_new,
    sigma_rr: sigma_rr_new,
    sigma_pp: sigma_pp_new,
    sigma_rp: sigma_rp_new,
    c: c_new,
    t_last_ms: nowMs,
    t_last_cal_ms: t_last_cal_new,
    attempts: prevState.attempts + 1,
    history: [
      ...prevState.history.slice(-19),
      {
        t: nowMs,
        modality,
        y,
        pPred: pClip,
        kappa: effKappa,
        rt_eff: rtInfo.rt_eff,
        speed_guess: rtInfo.speed_guess,
        wEff,
        mu_r: mu_r_new,
        mu_p: mu_p_new,
        c: c_new,
      },
    ],
  };

  // Plain-English explanation
  const reasons = [];
  reasons.push(`${modality} ${y >= 0.5 ? 'correct' : 'error'} (weight ${wEff.toFixed(2)}x)`);
  if (rtInfo.speed_guess) reasons.push(`speed-guess (${Math.round(rtInfo.rt_eff)}ms -> 0.1x weight)`);
  else reasons.push(`RT ${(rtInfo.rt_eff / 1000).toFixed(1)}s`);
  if (omissionInfo.triggered) reasons.push('Groq omission guard triggered');
  if (lengthPenalty < 1.0) reasons.push(`length hinge ${lengthPenalty.toFixed(3)}`);
  reasons.push(`calibration: ${calNote}`);

  return {
    nextState,
    diagnostics: {
      pPred: pClip,
      innovation,
      K: [K0, K1],
      wEff,
      rtInfo,
      lengthPenalty,
      omissionInfo,
      cov: covarianceDiagnostics(nextState),
      explanation: reasons.join(' | '),
    },
  };
}
