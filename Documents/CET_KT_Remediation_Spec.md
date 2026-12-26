# CET-KT Remediation Specification (Authoritative Judge Deliverable)

**Document Status:** Final / Authoritative  
**Scope:** Mathematical, algorithmic, and engineering remediation for the 7 critical failure modes in the CET-KT (Calibrated Evidence-Tracing Knowledge Tracing) engine.  
**Target Output:** Production implementation specification for Liguafy.

---

## Executive Summary

This specification formalizes the converged mathematical and engineering solutions for seven identified failure modes in CET-KT:
1. **Covariance Collapse & Non-PSD Instability** in the $2 \times 2$ state covariance $\Sigma_{u,k}$ (remediated via Joseph-form EKF updates, Fisher Information clamping, variance bounds, and correlation clamping).
2. **Calibration Drift & Null-Update Bias** in $c_{u,k}$ when `kappa_t === null` (remediated via strict null-freeze and wall-clock exponential decay toward $c_0 = 0.5$ with $T_{1/2} = 14\text{ days}$).
3. **Morpho-Syntactic Lemmatization Errors** (remediated via a ~300-entry CELEX/WordNet `IRREGULAR_MAP` paired with lexicon-guarded `ves -> f` and `C1C1 -> C1` suffix/gemination rules).
4. **Unbounded / Spoofable Response Times (RT)** (remediated via HMAC-signed `item_served_at` tokens, `visibilitychange`-aware `active_rt_ms`, server-side clamping, `speed_guess` down-weighting, and winsorization).
5. **IELTS 249/250 Word-Count Cliff & Groq `errors[]` Omission** (remediated via a $C^1$-smooth piecewise quadratic hinge anchored at $W=250$ and a Groq omission guard blending the Grammar sub-score).
6. **Unvalidated Hyperparameters & Off-Policy Selection Bias** (remediated via Hierarchical Empirical Bayes calibration, IPS/Doubly Robust off-policy evaluation, and ZPD targeting constrained to $p \in [0.65, 0.80]$ maximizing Expected Information Gain).
7. **Insufficient Pre-Production Validation & Rollout Controls** (remediated via 10k-step synthetic trajectory stress tests, 10% canary with automated gates, and 50/50 user-level stratified A/B testing with automated rollback).

---

## Fix 1: $2 \times 2$ State Covariance $\Sigma_{u,k}$ Stability (Joseph-Form EKF & PSD Guardrails)

### 1. Problem Statement & Exact Failure Mode
In the original CET-KT formulation, the $2 \times 2$ posterior covariance matrix $\Sigma_{u,k}$ over the latent ability vector $\theta_{u,k} = [r_{u,k}, p_{u,k}]^\top$ (receptive and productive mastery) was updated using the standard simplified Kalman covariance equation:
$$\Sigma_t = (I_2 - K_t H_m)\Sigma_{t|t-1}$$
Under finite-precision floating-point arithmetic (IEEE 754 `float64`), subtracting two nearly equal matrices can break symmetry ($\Sigma_t \ne \Sigma_t^\top$) and produce negative eigenvalues (loss of Positive Semi-Definiteness, PSD). Furthermore, when predicted probability $p_t \to 0$ or $p_t \to 1$, the Fisher Information $I_t = p_t(1 - p_t)$ approaches $0$, causing $I_t^{-1}$ to explode to $\infty$ or `NaN`. Unbounded variance shrinkage ($\sigma^2 \to 0$) also freezes learning prematurely, while unbounded correlation ($|\rho| \to 1$) causes singular matrix inversions.

### 2. Winning Solution Description & Concept
Adopt the **Joseph-form Extended Kalman Filter (EKF)** covariance update, which guarantees symmetry and positive semi-definiteness by construction as a sum of two quadratic forms. Pair this with:
- Probability clamping $p_t \in [10^{-6}, 1 - 10^{-6}]$ prior to computing $I_t^{-1}$.
- Explicit diagonal variance clamping $\sigma_{rr}, \sigma_{pp} \in [0.05^2, 1.5^2]$.
- Correlation coefficient clamping $\rho \in [-0.85, 0.85]$ with exact off-diagonal reconstruction $\sigma_{rp} = \rho\sqrt{\sigma_{rr}\sigma_{pp}}$.

### 3. Complete Mathematical Derivation
Let $\Sigma_{t|t-1} \in \mathbb{R}^{2 \times 2}$ be the prior covariance, $H_m \in \mathbb{R}^{1 \times 2}$ be the observation Jacobian for modality $m$, and $K_t \in \mathbb{R}^{2 \times 1}$ be the Kalman gain.

1. **Clamped Fisher Information:**
   $$\tilde{p}_t = \operatorname{clip}\!\left(p_t,\, 10^{-6},\, 1 - 10^{-6}\right)$$
   $$I_t = \tilde{p}_t (1 - \tilde{p}_t), \qquad I_t^{-1} = \frac{1}{\tilde{p}_t (1 - \tilde{p}_t)}$$

2. **Joseph-Form Covariance Update:**
   $$\Sigma_t^{\text{raw}} = (I_2 - K_t H_m)\,\Sigma_{t|t-1}\,(I_2 - K_t H_m)^\top + K_t I_t^{-1} K_t^\top$$
   Because $\Sigma_{t|t-1} \succeq 0$ and $I_t^{-1} > 0$, both terms are symmetric positive semi-definite, ensuring $\Sigma_t^{\text{raw}} \succeq 0$.

3. **Symmetrization & Diagonal Variance Clamping:**
   $$\Sigma_t^{\text{sym}} = \frac{1}{2}\left(\Sigma_t^{\text{raw}} + (\Sigma_t^{\text{raw}})^\top\right)$$
   $$\sigma_{rr} = \operatorname{clip}\!\left([\Sigma_t^{\text{sym}}]_{1,1},\, 0.05^2,\, 1.5^2\right)$$
   $$\sigma_{pp} = \operatorname{clip}\!\left([\Sigma_t^{\text{sym}}]_{2,2},\, 0.05^2,\, 1.5^2\right)$$

4. **Correlation Clamping & Off-Diagonal Reconstruction:**
   $$\rho_{\text{raw}} = \frac{[\Sigma_t^{\text{sym}}]_{1,2}}{\sqrt{\sigma_{rr}\,\sigma_{pp}}}$$
   $$\rho = \operatorname{clip}\!\left(\rho_{\text{raw}},\, -0.85,\, 0.85\right)$$
   $$\sigma_{rp} = \rho\sqrt{\sigma_{rr}\,\sigma_{pp}}$$
   $$\Sigma_t = \begin{bmatrix} \sigma_{rr} & \sigma_{rp} \\ \sigma_{rp} & \sigma_{pp} \end{bmatrix}$$

### 4. Edge Cases, Guardrails & Verification Criteria
- **Zero/Near-Zero Probability:** $\tilde{p}_t \in [10^{-6}, 1 - 10^{-6}]$ bounds $I_t^{-1} \le 10^6$, preventing division by zero.
- **PSD Guarantee:** Since $|\rho| \le 0.85 < 1$ and $\sigma_{rr}, \sigma_{pp} \ge 0.0025 > 0$, $\det(\Sigma_t) = \sigma_{rr}\sigma_{pp}(1 - \rho^2) > 0$ and $\operatorname{tr}(\Sigma_t) > 0$, guaranteeing strict positive definiteness ($\Sigma_t \succ 0$).
- **Verification:** Assert `lambda_min(Sigma_t) > 0`, `||Sigma_t - Sigma_t.T||_F < 1e-12`, and `isfinite(Sigma_t)` across all 10,000-step synthetic stress tests.

---

## Fix 2: $c_{u,k}$ Null-Freeze & Wall-Clock Decay

### 1. Problem Statement & Exact Failure Mode
The calibration confidence parameter $c_{u,k} \in [0, 1]$ tracks how well-calibrated the learner's self-assessment or production confidence is. In the original design, when an observation lacked a valid calibration signal (`kappa_t === null`), the update still executed a decay or default step, causing $c_{u,k}$ to drift artificially during uncalibrated practice. Additionally, decay was tied to event count rather than elapsed wall-clock time, penalizing active learners and failing to model true temporal forgetting.

### 2. Winning Solution Description & Concept
Implement a **strict Null-Freeze** when `kappa_t === null` (no-op on $c_{u,k}$ and $t_{\text{last\_cal}}$), paired with **wall-clock exponential decay** toward the neutral prior $c_0 = 0.5$ using elapsed time $\Delta t_{\text{cal}} = t - t_{\text{last\_cal}}$ with a half-life of $T_{1/2} = 14\text{ days}$ whenever a valid `kappa_t !== null` arrives.

### 3. Complete Mathematical Derivation
Let $c_{u,k}^{(t^-)}$ be the stored calibration state at timestamp $t_{\text{last\_cal}}$, and $c_0 = 0.5$ be the neutral prior.

- **Case A (`kappa_t === null`):**
  $$c_{u,k}^{(t)} = c_{u,k}^{(t^-)}, \qquad t_{\text{last\_cal}} \leftarrow t_{\text{last\_cal}}$$
  *(Strict no-op; state and timestamp remain unchanged.)*

- **Case B (`kappa_t !== null`):**
  1. Compute elapsed wall-clock time in days (clamped non-negative):
     $$\Delta t_{\text{cal}} = \max\!\left(0,\, t - t_{\text{last\_cal}}\right)$$
  2. Apply exponential decay toward $c_0 = 0.5$ with $T_{1/2} = 14\text{ days}$:
     $$\lambda_{\text{cal}} = \frac{\ln 2}{T_{1/2}} = \frac{\ln 2}{14\text{ days}}$$
     $$\tilde{c}_{u,k} = c_0 + \left(c_{u,k}^{(t^-)} - c_0\right) \exp\!\left(-\lambda_{\text{cal}}\,\Delta t_{\text{cal}}\right)$$
  3. Apply the calibration evidence update using $\tilde{c}_{u,k}$ and `kappa_t`, then update $t_{\text{last\_cal}} \leftarrow t$.

### 4. Edge Cases, Guardrails & Verification Criteria
- **Clock Skew / Out-of-Order Events:** $\max(0, t - t_{\text{last\_cal}})$ prevents negative $\Delta t_{\text{cal}}$ from amplifying $(c - c_0)$ above bounds.
- **First Calibration Event:** If $t_{\text{last\_cal}}$ is unset, initialize $\tilde{c}_{u,k} = c_0 = 0.5$ and set $t_{\text{last\_cal}} = t$.
- **Verification:** Unit tests must confirm bit-exact invariance of $c_{u,k}$ across arbitrary sequences of `kappa_t === null` events, and exact half-life decay $\tilde{c} - 0.5 = 0.5(c - 0.5)$ at $\Delta t_{\text{cal}} = 14\text{ days}$.

---

## Fix 3: Morpho-Syntactic Normalizer (Lexicon-Guarded Lemmatization)

### 1. Problem Statement & Exact Failure Mode
Naive regex-based suffix stripping in the original normalizer corrupted irregular forms and valid English words (e.g., stripping `-ves` to `-f` on `drives -> drif` or `leaves` ambiguity, or stripping geminated consonants `C1C1 -> C1` on `boss -> bos`, `pass -> pas`, `glass -> glas`). This caused false-negative vocabulary matching and corrupted knowledge-component (KC) attribution.

### 2. Winning Solution Description & Concept
Replace naive regex stripping with a **two-tier deterministic Morpho-Syntactic Normalizer**:
1. **Tier 1 (~300-entry `IRREGULAR_MAP`):** Exact lookup table sourced from CELEX and WordNet covering irregular verbs, irregular plurals, and suppletive/irregular comparatives/superlatives.
2. **Tier 2 (Lexicon-Guarded Morphological Rules):** Apply `ves -> f` (or `fe`) and gemination reduction `C1C1 -> C1` **only** when the resulting candidate lemma is verified against the target English lexicon (e.g., `knives -> knife`, `wolves -> wolf`, `running -> run`, while blocking `boss -> bos`).

### 3. Complete Mathematical & Algorithmic Specification
Let $\mathcal{L}$ be the canonical English lemma lexicon and $\mathcal{M}_{\text{irreg}}$ be the ~300-entry `IRREGULAR_MAP`. Given an input token $w$ (lowercased and trimmed):

$$\operatorname{Normalize}(w) = \begin{cases} \mathcal{M}_{\text{irreg}}[w], & \text{if } w \in \operatorname{dom}(\mathcal{M}_{\text{irreg}}) \\ \operatorname{LexiconGuardedStem}(w, \mathcal{L}), & \text{otherwise} \end{cases}$$

Where $\operatorname{LexiconGuardedStem}(w, \mathcal{L})$ evaluates candidate transforms $w \mapsto w'$ in priority order and accepts $w'$ **if and only if** $w' \in \mathcal{L}$:
- **Rule 1 (`-ves` $\to$ `-f` / `-fe`):** If $w$ ends in `ves`, test $w' = \text{stem} + \text{f}$ and $w'' = \text{stem} + \text{fe}$; accept the first present in $\mathcal{L}$.
- **Rule 2 (Gemination `C1C1` $\to$ `C1`):** After stripping inflectional suffixes (`-ing`, `-ed`, `-er`, `-est`), if the stem ends in a doubled consonant $C_1 C_1$ (where $C_1 \notin \{\text{f, l, s, z}\}$ or validated against $\mathcal{L}$), test $w' = \text{stem without final } C_1$; accept iff $w' \in \mathcal{L}$.

### 4. Edge Cases, Guardrails & Verification Criteria
- **Lexicon Guard:** Never emit a stemmed form not present in $\mathcal{L}$ when applying `ves -> f` or `C1C1 -> C1`.
- **Ambiguous Forms:** Words like `leaves` (verb `leave` vs. noun `leaf`) must be disambiguated by POS tag when available, defaulting to the higher-frequency lemma in $\mathcal{M}_{\text{irreg}}$ / $\mathcal{L}$ otherwise.
- **Verification:** Regression suite covering all ~300 `IRREGULAR_MAP` entries plus adversarial non-stems (`boss`, `glass`, `drives`, `series`, `species`).

---

## Fix 4: Server-Side Response Time (RT) Bounds & `speed_guess` Guard

### 1. Problem Statement & Exact Failure Mode
Client-reported response times (`rt_ms`) were trusted directly without server-side verification or background-tab accounting. Learners switching tabs inflated `rt_ms` to minutes/hours (skewing fluency estimates), while automated/spoofed requests or rapid-clicking could submit `rt_ms <= 0` or sub-human latencies (`< 300 ms`), corrupting the speed-accuracy trade-off and EKF updates.

### 2. Winning Solution Description & Concept
Implement **cryptographic server-side RT bounding** combined with **active-time client telemetry**:
- Server issues an **HMAC-signed `item_served_at` token** when serving an item.
- Client tracks `active_rt_ms` using `performance.now()` minus accumulated `visibilitychange` background time.
- Server computes effective RT by taking the minimum of client `active_rt_ms` and server elapsed time (`now - item_served_at`), clamped to `[\text{RT\_MIN\_MS}, \text{RT\_MAX\_MS}]`.
- Responses with `rt_eff <= 300 ms` are flagged `speed_guess` and down-weighted to `0.1 * w_t`. Responses exceeding `RT_MAX_MS` are winsorized to `RT_MAX_MS`.

### 3. Complete Mathematical Derivation
Let $t_{\text{served}}$ be the verified timestamp from the HMAC-signed `item_served_at` token, $t_{\text{now}}$ be the server receipt timestamp, and $\text{active\_rt\_ms}$ be the client's foreground-only duration.

1. **Elapsed & Effective RT:**
   $$\text{rt}_{\text{server}} = \max\!\left(0,\, t_{\text{now}} - t_{\text{served}}\right)$$
   $$\text{rt}_{\text{raw}} = \min\!\left(\text{active\_rt\_ms},\, \text{rt}_{\text{server}}\right)$$
   $$\text{rt}_{\text{eff}} = \min\!\left(\text{RT\_MAX\_MS},\, \max\!\left(\text{RT\_MIN\_MS},\, \text{rt}_{\text{raw}}\right)\right)$$

2. **Speed-Guess Flag & Weighting:**
   $$\text{speed\_guess} = \mathbb{I}\!\left(\text{rt}_{\text{eff}} \le 300\text{ ms}\right)$$
   $$w_t^{\text{eff}} = \begin{cases} 0.1\, w_t, & \text{if } \text{speed\_guess} = 1 \\ w_t, & \text{otherwise} \end{cases}$$

### 4. Edge Cases, Guardrails & Verification Criteria
- **Tampered / Expired Token:** If HMAC verification fails or `item_served_at` is missing, reject the RT telemetry and fall back to neutral weight or reject the submission per API policy.
- **Negative Client Telemetry:** If `active_rt_ms < 0` or `NaN`, clamp to `RT_MIN_MS` and trigger `speed_guess`.
- **Verification:** Integration tests verifying HMAC tamper rejection, `visibilitychange` subtraction, exact winsorization at `RT_MAX_MS`, and `0.1 * w_t` weighting at `rt_eff <= 300 ms`.

---

## Fix 5: IELTS 249/250 Word-Count Cliff & Groq `errors[]` Omission Guard

### 1. Problem Statement & Exact Failure Mode
1. **IELTS 249/250 Cliff:** The original length penalty applied a hard step function at $W = 250$ words, causing an abrupt discontinuity in the writing score between $W = 249$ and $W = 250$.
2. **Groq `errors[]` Omission:** The LLM evaluator (Groq) occasionally returned an empty `errors[]` array (`errors.length === 0`) despite assigning a low Grammar sub-score (`Grammar < 7.0`) on substantive essays (`W >= 30`), causing CET-KT to treat the essay as error-free ($\kappa_t = 1.0$) and over-credit mastery.

### 2. Winning Solution Description & Concept
1. **Smooth Piecewise Hinge:** Replace the step function with a **$C^1$-continuous piecewise quadratic hinge** anchored at $W = 250$, smoothly transitioning from $1.0$ at $W \ge 250$ down to a floor of $0.5$.
2. **Groq Omission Guard:** When `errors.length === 0 && Grammar < 7.0 && W >= 30`, halve the evidence weight ($w_\kappa \leftarrow 0.5\, w_\kappa$) and blend the normalized Grammar sub-score into $\kappa_t$.

### 3. Complete Mathematical Derivation

#### A. $C^1$-Smooth Length Penalty $P_{\text{len}}(W)$
$$P_{\text{len}}(W) = \begin{cases} 1.0, & W \ge 250 \\ \max\!\left(0.5,\; 1 - 0.5\left(\dfrac{250 - W}{50}\right)^2\right), & W < 250 \end{cases}$$
At $W = 250$, $P_{\text{len}}(250^-) = P_{\text{len}}(250^+) = 1.0$ and $\frac{dP_{\text{len}}}{dW}(250^-) = \frac{dP_{\text{len}}}{dW}(250^+) = 0$, guaranteeing $C^1$ continuity. The floor $0.5$ is reached at $W = 200$.

#### B. Groq `errors[]` Omission Guard
Let $\mathcal{G}_{\text{omission}} = \mathbb{I}(\text{errors.length} = 0 \;\land\; \text{Grammar} < 7.0 \;\land\; W \ge 30)$. When $\mathcal{G}_{\text{omission}} = 1$:
$$w_\kappa \leftarrow 0.5\, w_\kappa$$
$$\kappa_t \leftarrow \alpha_{\text{blend}}\,\kappa_t + (1 - \alpha_{\text{blend}})\,\frac{\text{Grammar}}{9.0}$$
where $\text{Grammar} \in [0, 9.0]$ is the IELTS Grammar sub-score and $\alpha_{\text{blend}} \in (0, 1)$ is the calibrated blend factor.

### 4. Edge Cases, Guardrails & Verification Criteria
- **Zero/Negative Word Count:** Clamp $W \ge 0$; for $W \le 200$, $P_{\text{len}}(W) = 0.5$.
- **Verification:** Assert $|P_{\text{len}}(250) - P_{\text{len}}(249)| < 2.5 \times 10^{-4}$ (eliminating the cliff) and verify that `errors.length === 0 && Grammar === 5.0 && W === 100` triggers $w_\kappa \leftarrow 0.5\, w_\kappa$ and lowers $\kappa_t$.

---

## Fix 6: Empirical Calibration, Off-Policy Evaluation & ZPD Targeting

### 1. Problem Statement & Exact Failure Mode
Model hyperparameters (priors, transition noise, slip/guess rates) were hand-tuned rather than empirically calibrated, and item-selection policies were evaluated on-policy without correcting for historical logging bias. Furthermore, unconstrained item selection could serve items that were either too easy ($p > 0.80$, low information) or too hard ($p < 0.65$, learner frustration).

### 2. Winning Solution Description & Concept
1. **Hierarchical Empirical Bayes (EB):** Estimate population-level priors and shrink per-KC / per-learner parameters toward the empirical prior using observed log-likelihoods.
2. **IPS / Doubly Robust (DR) Off-Policy Evaluation:** Evaluate candidate policies using Inverse Propensity Scoring (IPS) and Doubly Robust estimators to correct for logging-policy selection bias.
3. **Constrained ZPD Targeting:** Restrict candidate items to the Zone of Proximal Development $p_t \in [0.65, 0.80]$ and select the item maximizing Expected Information Gain (EIG).

### 3. Complete Mathematical Derivation
- **Doubly Robust (DR) Policy Value Estimator:**
  $$\hat{V}_{\text{DR}}(\pi) = \frac{1}{N} \sum_{i=1}^{N} \left[ \hat{r}(x_i, \pi(x_i)) + \frac{\mathbb{I}(a_i = \pi(x_i))}{\pi_0(a_i \mid x_i)} \left(r_i - \hat{r}(x_i, a_i)\right) \right]$$
  where $\pi_0$ is the logging propensity, $\pi$ is the target policy, and $\hat{r}$ is the outcome model.

- **Constrained ZPD Item Selection:**
  $$\mathcal{I}_{\text{ZPD}}(u, t) = \left\{ i \in \mathcal{I}_{\text{avail}} \;\middle|\; p_{u,i,t} \in [0.65,\, 0.80] \right\}$$
  $$i^* = \arg\max_{i \in \mathcal{I}_{\text{ZPD}}(u, t)} \operatorname{EIG}(i \mid \Sigma_{u,k,t})$$

### 4. Edge Cases, Guardrails & Verification Criteria
- **Empty ZPD Set:** If $\mathcal{I}_{\text{ZPD}}(u, t) = \emptyset$, fall back to the item minimizing $|p_{u,i,t} - 0.725|$ (midpoint of $[0.65, 0.80]$).
- **Propensity Clipping:** Clip $\pi_0(a_i \mid x_i) \ge \epsilon_{\text{IPS}}$ (e.g., $0.05$) to bound IPS/DR variance.
- **Verification:** Offline DR evaluation must demonstrate statistically significant improvement over $\pi_0$ before canary deployment.

---

## Fix 7: Synthetic Stress Testing, Canary Gates & Stratified A/B Rollout

### 1. Problem Statement & Exact Failure Mode
Deploying knowledge-tracing updates without long-horizon numerical stress tests or gated rollouts risks silent `NaN` propagation, latency spikes, and calibration regressions in production.

### 2. Winning Solution Description & Concept
Enforce a **three-stage release pipeline**:
1. **10k-Step Synthetic Trajectory Stress Tests:** Verify PSD invariants, `NaN`/`Inf` resilience, and calibration metrics (ECE, Brier score).
2. **10% Canary Deployment:** Automated health gates on p95/p99 latency, 5xx error rate, and online ECE.
3. **50/50 User-Level Stratified A/B Test:** Stratified by CEFR level, powered for Minimum Detectable Effect (MDE), with automated rollback triggers.

### 3. Complete Verification & Rollout Criteria
- **Stage 1 (Synthetic Stress Test):**
  - $N \ge 10{,}000$ sequential updates per trajectory across adversarial regimes (all-correct, all-incorrect, alternating, `kappa_t === null` bursts, `speed_guess` bursts).
  - Pass criteria: $0$ `NaN`/`Inf` values, $100\%$ $\Sigma_t \succ 0$, ECE $\le 0.05$, Brier score non-degrading vs. baseline.
- **Stage 2 (10% Canary):**
  - Automated rollback if p99 latency $> \text{baseline} + 15\%$, error rate $> 0.5\%$, or online ECE degrades $> 0.02$.
- **Stage 3 (50/50 Stratified A/B):**
  - User-level randomization stratified by CEFR (`A1`–`C2`), sample size powered for target MDE ($\alpha = 0.05$, $1 - \beta = 0.80$), with automated rollback on guardrail breach.
