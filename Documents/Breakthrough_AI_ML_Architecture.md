# Linguafy — How to Build a Breakthrough AI/ML Engine (`CET-KT`)

> **Made by:** Two AI reviewers (an **ML Scientist** and a **UX & Accuracy Skeptic**) who inspected the entire `d:\Liguafy` codebase, argued over every detail, and agreed on this single best plan.

---

## 1. What Is Broken in Linguafy Right Now?

Right now, Linguafy has 6 great practice studios, **but none of them talk to each other**, and most decisions use simple fixed rules instead of real intelligence:

1. **The 30-Question Wall (`src/App.jsx`, `backend/src/routes/placement.js`):**
   - New users are locked out of every studio (`handleNavigate`) until they finish all 30 placement questions (`questionNumber >= 30`), even if the system already knows their level after 12 questions.
   - Active placement sessions live in an in-memory `Map()` (`activeSessions`), so if the server restarts mid-test, progress is lost.
   - Scoring uses fixed numbers (`+3 / +2 / 0 / -1 / -2 / -3`), picks questions with `Math.random()`, and records your speed (`paceSignal`) without ever using it to pick the next question.

2. **Studios Don't Share What They Learn (`grammar.js`, `vocabulary.js`, `Overview.jsx`):**
   - **Grammar Lab (`GET /api/drills/grammar`):** Picks random drills (`Math.random()`). It ignores your placement weak spots and ignores how long you took (`time_spent_seconds`).
   - **Confidence Mashing (`GrammarLab.jsx`):** Pre-selects `confidence = 'sure'` by default. A user pressing `1–4` + `Enter` rapidly gets marked "sure" even when guessing, which ruins calibration.
   - **Vocabulary (`vocabulary.js`):** `GET /api/vocabulary/daily` gives everyone on the same tier the exact same word based on today's date (`Date.now() / 86400000 % length`), ignores `vocabTierReached` and `next_review`, and `usesWord()` fails on word endings (like `meticulously` for `meticulous`) or tricks (like `unhappy` for `happy`).
   - **Frozen Overview (`Overview.jsx`):** Shows your old placement score instead of your live Grammar Lab progress, so your heatmap stays stuck even after you improve.

3. **Writing, IELTS & Roleplay Feedback Disappears (`groq.js`, `writing.js`, `exam.js`, `conversation.js`):**
   - When Groq finds mistakes (`errors`, `common_errors`, `grammar_notes`), those mistakes are saved in logs—**they never update your skill score or tell Grammar Lab what to drill next.**
   - `writing.js` silently fills missing AI scores with `70`, and `exam.js` grades IELTS essays without even seeing the essay question (`task_prompt`).
   - The new R29/R30 `lab.skill` / `lab.edge` curriculum graph (`r29/engine.mjs`) is also disconnected from Placement, Writing, Exam, and Roleplay.

---

## 2. The Breakthrough Idea: **CET-KT**
### *(Cross-Modal Epistemic & Transfer-Aware Knowledge Tracing)*

Instead of running slow, expensive GPU neural nets or making multiple slow AI calls, Linguafy's breakthrough is a **fast, smart math engine running directly in Node.js + Postgres/SQLite (< 10ms per answer, zero GPU, works from User #1)**.

For every English skill $k$ (starting with our 15 `ALL_GRAMMAR_TOPICS` + vocabulary levels, and adding R29 `lab.edge` topic links when `isDraftV2Enabled()` is on), the system tracks **3 numbers**:

$$\mathbf{z}_{u,k} = (\mu_{u,k},\ \sigma_{u,k},\ c_{u,k})$$

In plain words:
1. **$\mu_{u,k}$ (Skill Level):** How strong you are at this skill right now.
2. **$\sigma_{u,k}$ (Uncertainty):** How sure the app is about that score (shrinks as you answer more, grows if you haven't practiced in a while or give mixed results).
3. **$c_{u,k}$ (Self-Awareness / Calibration):** Tracks whether you are **truly confident**, **guessing**, or **overconfident** (wrong when you felt sure).

### Why This Beats Duolingo, Grammarly, and Speak
- **Multiple-Choice vs. Real Writing (`T_{r \to p}` Transfer):**
  Picking the right option in a quiz (`PlacementTest`, `GrammarLab`) is easy. Using that rule correctly while writing an email or chatting (`WritingStudio`, `RoleplayStudio`, `ExamPrep`) is much harder. `CET-KT` weights mistakes in real Writing/Roleplay **1.8×–2.5× heavier** and raises uncertainty ($\sigma_{u,k}$) so the app catches people who pass quizzes but still make mistakes in real life.
- **Speed + Confidence + Accuracy Together (`log RT` + `confidence`):**
  - **Right + Fast + Sure** $\implies$ True fluency (review again much later).
  - **Right + Slow + Sure** $\implies$ You know the rule, but had to think hard (review again sooner to build speed).
  - **Wrong + Fast + Sure** $\implies$ Deep blind spot / native-language habit (flag immediately for practice).
- **100% Clear Explanations (No Black Box):**
  Every score change is a simple sum of reasons we can show in plain English:
  > *"Conditionals: 64% mastery — 2 errors in Writing Studio (1.8× weight) + slow 39s answer in Grammar Lab."*

---

## 3. Smart Rules That Keep the App Fast, Fair & Easy to Use

Both reviewers agreed on **5 strict rules** so this ML engine improves both **UX ease** and **real-world accuracy**:

1. **End the 30-Question Wall (`PlacementTest.jsx`, `App.jsx`):**
   - **Smart Early Stop:** During Placement, the app uses **BALD (Expected Information Gain)** to pick the single most informative question each step. As soon as it is `85%+` sure of your CEFR level ($\sigma_{\text{CEFR}} < 0.25$)—usually in **10 to 15 questions**—it lets you finish right away.
   - **Explore First:** Users can also skip straight into Writing, Roleplay, or Grammar, and the app learns their level silently from what they do.

2. **Two Different Question-Picking Modes (No Frustration):**
   - **In Placement Test:** Uses **BALD** (harder, high-information questions) to find your exact level fast.
   - **In Practice (`GrammarLab`, `VocabularyLab`):** Uses **ZPD (70%–80% success sweet spot) + Spaced Review (`next_review`) + Uncertainty ($\sigma_{u,k}$)**. That way, practice feels motivating and builds confidence instead of throwing constant 50/50 coin-flips at you.

3. **Clean, Cheat-Proof Tracking:**
   - **No `'sure'` Default:** `GrammarLab.jsx` starts with `confidence = null`. Your calibration score ($c_{u,k}$) only updates when you actually tap `Sure` or `Not sure`—and getting a question right while `Not sure` still gives partial credit instead of `0`.
   - **Smart Timers:** Timers pause automatically if you switch browser tabs (`document.visibilityState === 'hidden'`), cap extreme delays at $2\times$ max time (`log(RT)` winsorizing), and ignore `< 2s` random button-mashing (`impulsive_noise`).

4. **Zero Extra AI Wait Time (`groq.js`):**
   - Instead of calling Groq twice, we ask the **same single Groq call** to also tag each mistake with a `skill_id` from our 15-topic list (`0ms` extra wait).
   - **Ignore Style Preferences:** Suggestions about `"style"`, `"register"`, or `"concision"` never lower your grammar score, and we cap how much one essay can drop a score so one quirky AI comment never ruins your progress.

5. **Honest, Accurate Grading (`writing.js`, `exam.js`, `vocabulary.js`):**
   - **Writing:** Remove the fake `|| 70` fallback; double-check Groq's grammar score against the real number of errors per word (`errors.length / word_count`).
   - **IELTS Exam:** Send the actual `task_type` and `task_prompt` to `scoreEssay()` so Groq checks if you answered the prompt, check word count, and calculate `band_estimate` cleanly from the 4 IELTS criteria.
   - **Vocabulary:** Upgrade `usesWord()` to recognize word forms (`meticulously`, `happily`, past/plural forms) in `0ms` without letting `unhappy` count for `happy`.

---

## 4. How Everything Connects (Closed Loop)

```mermaid
flowchart LR
  P["Smart Placement (Stops in 10-15 Qs)"] --> Z["CET-KT Brain (Skill, Uncertainty, Confidence)"]
  W["Writing / IELTS / Roleplay (Single Groq Call)"] -->|"Real-life mistakes (1.8x weight)"| Z
  G["Grammar Lab & Vocab (70-80% Sweet Spot + Review)"] -->|"Confidence + Tab-Paused Speed"| Z
  Z -->|"Live Heatmap + Plain Reasons"| D["Overview Dashboard"]
  Z -->|"Best Next Question (<10ms)"| G
```

---

## 5. Exact Files to Build & Update (100% Pure Node + React + Postgres/SQLite)

| Part | Files | What We Change |
| :--- | :--- | :--- |
| **Brain Engine** | `backend/src/services/cetkt.js` *(new)* | Fast math updater for $(\mu, \sigma, c)$, Writing-to-Drill transfer ($T_{r \to p}$), BALD (Placement) & ZPD+Review (Practice) pickers, speed outlier filter |
| **Database** | `supabase/schema.sql`, `backend/src/services/local.js` | Add `user_skill_state (user_id, skill_id, mu, sigma, calibration_bias, last_updated, next_review, attribution_log)` + save placement sessions |
| **AI Accuracy** | `backend/src/services/groq.js`, `writing.js`, `exam.js`, `vocabulary.js` | Tag `skill_id` in existing Groq call, send `task_prompt` to IELTS scorer, error-density score check, word-form matcher in `usesWord()` |
| **Routes** | `backend/src/routes/{placement,grammar,vocabulary,dashboard}.js` | 10–15 Q early-stop Placement, ZPD/due-review selection, send live `CET-KT` state to Overview |
| **Frontend UX** | `src/App.jsx`, `PlacementTest.jsx`, `GrammarLab.jsx`, `Overview.jsx`, `ExamPrep.jsx` | Remove hard studio lock, `null` default confidence, pause timer on tab switch, live heatmap with plain-English reasons |

---

## 6. How We Measure Success
- **2× Faster Onboarding:** Placement drops from **30 questions to 10–15 questions** with equal or better accuracy.
- **Instant Feel:** Next-question picking and skill updates take **under 10ms**, with **zero** extra AI calls.
- **True Accuracy:** Fixes fake `70` fallback scores, fixes IELTS off-topic scoring, fixes vocabulary word-ending bugs, and keeps your **Overview** heatmap 100% live with your actual Writing and Roleplay skills.
