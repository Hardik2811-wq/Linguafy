#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { fileURLToPath } from 'node:url';

import { isGroqConfigured } from './lib/env.js';
import {
  SKILLS,
  createInitialUserState,
  createInitialSkillState,
  signServedToken,
  selectZPDItem,
  updateSkillState,
  ieltsLengthPenalty,
  applyGroqOmissionGuard,
} from './lib/cetkt.js';
import { normalizeToken } from './lib/normalizer.js';
import { gradeWritingWithGroq } from './lib/groq.js';
import { QUIZ_ITEMS, WRITING_PROMPTS } from './lib/items.js';
import { runStressSuite } from './lib/stress.js';
import { C, clearScreen, headerBox, line, badge, printSkillSnapshot, progressBar, logitToPercent } from './lib/ui.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATE_PATH = path.join(__dirname, 'cetkt-state.json');

function loadState() {
  try {
    if (fs.existsSync(STATE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
      if (!parsed.skills) parsed.skills = {};
      for (const sk of SKILLS) {
        if (!parsed.skills[sk]) parsed.skills[sk] = createInitialSkillState();
      }
      return parsed;
    }
  } catch {
    // ignore corrupt local state
  }
  return createInitialUserState();
}

function saveState(state) {
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), 'utf8');
}

function printStressReport() {
  headerBox('CET-KT 10,000-Step Stress Test & Math Audit (Fix 7)', 'Verifying Joseph-form EKF, PSD, Null-Freeze, Smooth Hinge & Omission Guard');
  const t0 = performance.now();
  const { results, invariants } = runStressSuite(10_000);
  const elapsed = (performance.now() - t0).toFixed(1);

  console.log(`\n${C.bold}Regime Results (10,000 steps each):${C.reset}`);
  console.log(line());
  console.log(
    `${'Regime'.padEnd(20)} ${'NaN'.padStart(5)} ${'Non-PD'.padStart(7)} ${'NullErr'.padStart(8)} ${'Brier'.padStart(8)} ${'ECE'.padStart(8)}  Status`
  );
  console.log(line());

  let allPassed = true;
  for (const r of results) {
    if (!r.passed) allPassed = false;
    const status = r.passed ? badge('PASS', 'ok') : badge('FAIL', 'err');
    console.log(
      `${r.regime.padEnd(20)} ${String(r.nanCount).padStart(5)} ${String(r.nonPdCount).padStart(7)} ${String(r.nullFreezeViolations).padStart(8)} ${r.brier.toFixed(4).padStart(8)} ${r.ece.toFixed(4).padStart(8)}  ${status}`
    );
  }

  console.log(`\n${C.bold}Remediation Invariant Checks:${C.reset}`);
  console.log(`  IELTS W=250 exact 1.0 : ${invariants.ielts250Exact ? badge('PASS', 'ok') : badge('FAIL', 'err')}`);
  console.log(`  IELTS 249->250 smooth : ${invariants.ieltsCliffSmooth ? badge('PASS', 'ok') : badge('FAIL', 'err')} (Δ=${invariants.cliffDelta.toExponential(2)})`);
  console.log(`  Groq omission guard   : ${invariants.omissionTriggered ? badge('PASS', 'ok') : badge('FAIL', 'err')}`);
  console.log(`  HMAC token issued     : ${invariants.hmacTokenIssued ? badge('PASS', 'ok') : badge('FAIL', 'err')}`);
  console.log(`\n${C.dim}Completed 50,000 total EKF updates in ${elapsed} ms.${C.reset}`);
  return allPassed && invariants.ieltsCliffSmooth && invariants.ielts250Exact && invariants.omissionTriggered && invariants.hmacTokenIssued;
}

// Non-interactive CLI flag for quick verification
if (process.argv.includes('--stress')) {
  const ok = printStressReport();
  process.exit(ok ? 0 : 1);
}

async function pause(rl) {
  await rl.question(`\n${C.dim}Press Enter to return to menu...${C.reset}`);
}

async function modeAdaptiveQuiz(rl, state) {
  clearScreen();
  headerBox('Mode 1: Adaptive Quiz (ZPD + Confidence + HMAC RT)', 'Selects items in ZPD p ∈ [0.65, 0.80] maximizing Expected Information Gain');

  const recentIds = state.eventLog.slice(-5).map((e) => e.itemId).filter(Boolean);
  // Pick skill with highest uncertainty (trace of Sigma) to maximize learning
  const targetSkill = [...SKILLS].sort(
    (a, b) => (state.skills[b].sigma_rr + state.skills[b].sigma_pp) - (state.skills[a].sigma_rr + state.skills[a].sigma_pp)
  )[0];

  const skillItems = QUIZ_ITEMS.filter((it) => it.skill === targetSkill);
  const pick = selectZPDItem(state.skills[targetSkill], skillItems, 'MC', recentIds);
  const { item, p, eig, fallback } = pick;

  const servedToken = signServedToken(item.id, Date.now());
  const startPerf = performance.now();

  console.log(`\n${badge(`Skill: ${item.skill}`, 'info')} ${badge(`Difficulty b=${item.difficulty.toFixed(1)}`, 'info')} ${badge(fallback ? 'ZPD Fallback' : 'In ZPD [0.65-0.80]', fallback ? 'warn' : 'ok')}`);
  console.log(`${C.dim}Predicted p=${(p * 100).toFixed(1)}% | Expected Info Gain (EIG)=${eig.toFixed(4)}${C.reset}\n`);
  console.log(`${C.bold}${C.white}${item.question}${C.reset}\n`);

  item.options.forEach((opt, idx) => {
    console.log(`  ${C.cyan}[${idx + 1}]${C.reset} ${opt}`);
  });

  const ansRaw = await rl.question(`\n${C.bold}Your answer (1-4, or 'q' to cancel): ${C.reset}`);
  if (ansRaw.trim().toLowerCase() === 'q') return;

  const ansIdx = parseInt(ansRaw.trim(), 10) - 1;
  if (Number.isNaN(ansIdx) || ansIdx < 0 || ansIdx >= item.options.length) {
    console.log(badge('Invalid option.', 'err'));
    await pause(rl);
    return;
  }

  const activeRtMs = Math.round(performance.now() - startPerf);

  console.log(`\n${C.bold}How sure are you?${C.reset}  ${C.cyan}[1]${C.reset} Certain (0.95)  ${C.cyan}[2]${C.reset} Fairly sure (0.70)  ${C.cyan}[3]${C.reset} Not sure (0.35)  ${C.cyan}[4]${C.reset} Skip / Null`);
  const confRaw = await rl.question(`${C.bold}Confidence (1-4): ${C.reset}`);
  const confMap = { '1': 0.95, '2': 0.70, '3': 0.35, '4': null };
  const kappa = confMap[confRaw.trim()] !== undefined ? confMap[confRaw.trim()] : null;

  const correct = ansIdx === item.answer;
  console.log(correct ? `\n${badge('CORRECT', 'ok')}` : `\n${badge('INCORRECT', 'err')} Correct answer: ${C.green}${item.options[item.answer]}${C.reset}`);

  const { nextState, diagnostics } = updateSkillState(state.skills[item.skill], {
    nowMs: Date.now(),
    modality: 'MC',
    difficulty: item.difficulty,
    correct,
    kappa,
    servedToken,
    activeRtMs,
  });

  state.skills[item.skill] = nextState;
  state.eventLog.push({ t: Date.now(), itemId: item.id, skill: item.skill, modality: 'MC', correct, rt_eff: diagnostics.rtInfo.rt_eff });
  saveState(state);

  printSkillSnapshot(item.skill, nextState, diagnostics);
  await pause(rl);
}

async function modeWritingStudio(rl, state) {
  clearScreen();
  headerBox('Mode 2: AI Writing Studio (Anonymous Groq Grading)', 'Tests IELTS C^1 Hinge (W=250), Groq Omission Guard & Productive EKF Update');

  if (!isGroqConfigured()) {
    console.log(badge('Groq API key not found in cetkt-cli/.env', 'err'));
    await pause(rl);
    return;
  }

  console.log(`\n${C.bold}Choose a prompt:${C.reset}`);
  WRITING_PROMPTS.forEach((p, idx) => {
    console.log(`  ${C.cyan}[${idx + 1}]${C.reset} ${C.bold}${p.title}${C.reset}\n      ${C.dim}${p.prompt}${C.reset}`);
  });
  console.log(`  ${C.cyan}[4]${C.reset} Custom / Freeform prompt`);

  const pChoice = await rl.question(`\n${C.bold}Select (1-4): ${C.reset}`);
  const idx = parseInt(pChoice.trim(), 10) - 1;
  const selectedPrompt = WRITING_PROMPTS[idx]?.prompt || 'Freeform English Writing';

  const servedToken = signServedToken('writing_studio', Date.now());
  const startPerf = performance.now();

  console.log(`\n${C.yellow}Type or paste your English text below. On a new line, type ${C.bold}END${C.reset}${C.yellow} and press Enter:${C.reset}\n`);
  const lines = [];
  while (true) {
    const ln = await rl.question('');
    if (ln.trim() === 'END') break;
    lines.push(ln);
  }
  const essay = lines.join('\n').trim();
  if (!essay) {
    console.log(badge('Empty essay cancelled.', 'warn'));
    await pause(rl);
    return;
  }

  const activeRtMs = Math.round(performance.now() - startPerf);
  const words = essay.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  console.log(`\n${C.cyan}Grading anonymously via Groq (${wordCount} words)...${C.reset}`);
  try {
    const grade = await gradeWritingWithGroq(selectedPrompt, essay);
    const errors = Array.isArray(grade.errors) ? grade.errors : [];
    const grammarScore = Number(grade.grammar_score ?? 6.0);
    const overallBand = Number(grade.overall_band ?? 6.0);
    const isIeltsTask2 = idx === 0 || idx === 1;
    const penalty = isIeltsTask2 ? ieltsLengthPenalty(wordCount) : 1.0;
    const omission = applyGroqOmissionGuard({
      errorsCount: errors.length,
      grammarScore,
      wordCount,
      kappa: 0.85,
      wKappa: 1.0,
    });

    console.log(`\n${C.bold}${C.white}Groq Evaluation:${C.reset} Band ${C.brightCyan}${overallBand}${C.reset} | Grammar ${C.brightGreen}${grammarScore}/9${C.reset} | Words ${wordCount} | Length Hinge ${penalty.toFixed(3)}${isIeltsTask2 ? '' : ' (N/A)'}`);
    if (omission.triggered) {
      console.log(badge(`Omission Guard Triggered (errors=0, Grammar=${grammarScore}<7, W=${wordCount}>=30)`, 'warn'));
    }
    console.log(`${C.dim}${grade.feedback}${C.reset}\n`);

    if (errors.length > 0) {
      console.log(`${C.bold}Detected Errors (${errors.length}):${C.reset}`);
      for (const err of errors) {
        console.log(`  • ${C.red}${err.span}${C.reset} -> ${C.green}${err.correction}${C.reset} ${C.dim}[${err.topic}] ${err.reason}${C.reset}`);
      }
    } else {
      console.log(badge('0 grammar errors listed by Groq', 'ok'));
    }

    // Ask user for confidence instead of hardcoding
    console.log(`\n${C.bold}How confident were you in this writing?${C.reset}  ${C.cyan}[1]${C.reset} Certain (0.95)  ${C.cyan}[2]${C.reset} Fairly sure (0.70)  ${C.cyan}[3]${C.reset} Not sure (0.35)  ${C.cyan}[4]${C.reset} Skip / Null`);
    const confRaw = await rl.question(`${C.bold}Confidence (1-4): ${C.reset}`);
    const confMap = { '1': 0.95, '2': 0.70, '3': 0.35, '4': null };
    const userKappa = confMap[confRaw.trim()] !== undefined ? confMap[confRaw.trim()] : null;

    // Only update skills that actually had errors (avoid penalizing uninvolved skills)
    const errorTopics = new Set(errors.map((e) => e.topic).filter((t) => SKILLS.includes(t)));
    const scoreNorm = Math.max(0, Math.min(1, grammarScore / 9.0));
    const updatedSkills = [];

    for (const skill of errorTopics) {
      const { nextState } = updateSkillState(state.skills[skill], {
        nowMs: Date.now(),
        modality: 'Writing',
        difficulty: 0.2,
        correct: false,
        score: Math.min(0.35, scoreNorm * 0.5),
        kappa: userKappa,
        servedToken,
        activeRtMs,
        wordCount: isIeltsTask2 ? wordCount : 250,
        errorsCount: errors.length,
        grammarScore,
      });
      state.skills[skill] = nextState;
      updatedSkills.push(skill);
    }

    state.eventLog.push({ t: Date.now(), modality: 'Writing', wordCount, overallBand, errors: errors.length, updatedSkills });
    saveState(state);
    console.log(`\n${badge(updatedSkills.length ? `Updated CET-KT for: ${updatedSkills.join(', ')}` : 'No targeted skill errors to penalize!', 'ok')}`);
  } catch (err) {
    console.log(badge(`Groq grading error: ${err.message}`, 'err'));
  }

  await pause(rl);
}

async function modeSandboxSimulator(rl, state) {
  clearScreen();
  headerBox('Mode 3: Sandbox Event Simulator', 'Manually inject edge cases (kappa=null, speed_guess RT, W=249 vs 250, time-skip)');

  console.log(`\nSkills: ${SKILLS.map((s, i) => `${C.cyan}[${i + 1}]${C.reset} ${s}`).join('  ')}`);
  const sIdx = parseInt((await rl.question('Choose skill (1-6): ')).trim(), 10) - 1;
  const skill = SKILLS[sIdx] || 'conditionals';

  const modRaw = (await rl.question('Modality ([1] MC, [2] Writing): ')).trim();
  const modality = modRaw === '2' ? 'Writing' : 'MC';

  const corrRaw = (await rl.question('Correct? (y/n): ')).trim().toLowerCase();
  const correct = corrRaw !== 'n';

  const kappaRaw = (await rl.question('Confidence kappa (0.0 - 1.0, or "null"): ')).trim().toLowerCase();
  const kappa = kappaRaw === 'null' || kappaRaw === '' ? null : Math.max(0, Math.min(1, parseFloat(kappaRaw)));

  const rtRaw = (await rl.question('Response Time in ms (e.g. 150 for speed_guess, 4000 normal): ')).trim();
  const overrideRtMs = Number.isFinite(parseFloat(rtRaw)) ? parseFloat(rtRaw) : 3500;

  const daysRaw = (await rl.question('Simulated days elapsed since last event (e.g. 0 or 14): ')).trim();
  const dtDays = Math.max(0, parseFloat(daysRaw) || 0);

  let wordCount;
  let errorsCount;
  let grammarScore;
  if (modality === 'Writing') {
    wordCount = parseInt((await rl.question('Word count W (e.g. 249 or 250): ')).trim(), 10) || 250;
    errorsCount = parseInt((await rl.question('Groq errors.length (e.g. 0 or 2): ')).trim(), 10) || 0;
    grammarScore = parseFloat((await rl.question('Groq Grammar sub-score 0-9 (e.g. 5.5): ')).trim()) || 6.5;
  }

  const baseT = state.skills[skill].t_last_ms || Date.now();
  const simNow = baseT + dtDays * 86_400_000;

  const { nextState, diagnostics } = updateSkillState(state.skills[skill], {
    nowMs: simNow,
    modality,
    difficulty: 0.0,
    correct,
    kappa,
    overrideRtMs,
    wordCount,
    errorsCount,
    grammarScore,
  });

  state.skills[skill] = nextState;
  state.eventLog.push({ t: simNow, modality, skill, correct, rt_eff: diagnostics.rtInfo.rt_eff, sandbox: true });
  saveState(state);

  printSkillSnapshot(skill, nextState, diagnostics);
  await pause(rl);
}

async function modeNormalizerTester(rl) {
  clearScreen();
  headerBox('Mode 4: Morpho-Syntactic Normalizer Tester (Fix 3)', 'Tier 1 (~300 Irregulars) + Tier 2 (Lexicon-Guarded ves->f/fe & C1C1->C1)');

  const adversarial = ['knives', 'leaves', 'boss', 'glass', 'chief', 'beliefs', 'visited', 'offered', 'running', 'stopped', 'went', 'criteria', 'worse', 'driving'];
  console.log(`\n${C.bold}Adversarial Benchmark Suite:${C.reset}`);
  console.log(line());
  for (const w of adversarial) {
    const res = normalizeToken(w);
    console.log(`  ${w.padEnd(12)} -> ${C.brightGreen}${res.lemma.padEnd(12)}${C.reset} ${C.dim}(${res.tier}: ${res.rule})${C.reset}`);
  }

  console.log(`\n${C.yellow}Type any word to normalize (or Enter to exit):${C.reset}`);
  while (true) {
    const w = (await rl.question('> ')).trim();
    if (!w) break;
    const res = normalizeToken(w);
    console.log(`  ${res.token} -> ${C.brightCyan}${res.lemma}${C.reset} ${C.dim}[${res.tier} / ${res.rule}]${C.reset}`);
  }
}

async function modeInspector(rl, state) {
  clearScreen();
  headerBox('Mode 6: Skill Matrix & Telemetry Inspector', 'Isolated local sandbox state (cetkt-state.json)');
  for (const skill of SKILLS) {
    printSkillSnapshot(skill, state.skills[skill]);
  }
  console.log(`\n${C.bold}Recent Events (${state.eventLog.length} total):${C.reset}`);
  for (const ev of state.eventLog.slice(-6)) {
    console.log(`  ${C.dim}${new Date(ev.t).toISOString()}${C.reset} | ${ev.modality} | ${ev.skill || 'essay'} | ${JSON.stringify(ev)}`);
  }
  await pause(rl);
}

async function main() {
  const rl = readline.createInterface({ input, output });
  let state = loadState();

  while (true) {
    clearScreen();
    headerBox(
      'CET-KT Standalone Interactive Testbench CLI',
      `Isolated Sandbox | Groq AI: ${isGroqConfigured() ? 'Connected (Hidden)' : 'Missing'} | Node ${process.version}`
    );

    // Quick mini-bar overview
    console.log(`\n${C.bold}Current Skill Snapshot (Quiz / Writing):${C.reset}`);
    for (const sk of SKILLS) {
      const s = state.skills[sk];
      const rPct = logitToPercent(s.mu_r);
      const pPct = logitToPercent(s.mu_p);
      console.log(
        `  ${sk.padEnd(14)} Quiz ${progressBar(rPct / 100, 10, C.brightCyan)} ${String(rPct).padStart(3)}%  |  Write ${progressBar(pPct / 100, 10, C.magenta)} ${String(pPct).padStart(3)}%  |  c=${Math.round(s.c * 100)}%`
      );
    }

    console.log(`\n${line()}`);
    console.log(`  ${C.cyan}[1]${C.reset} Adaptive Quiz Mode (ZPD Item Selection + Confidence + Live RT)`);
    console.log(`  ${C.cyan}[2]${C.reset} AI Writing Studio (Anonymous Groq Grading + IELTS Hinge + Omission Guard)`);
    console.log(`  ${C.cyan}[3]${C.reset} Sandbox Event Simulator (Manual Inject: kappa=null, RT, W=249/250, Time-Skip)`);
    console.log(`  ${C.cyan}[4]${C.reset} Morpho-Syntactic Normalizer Tester (Fix 3 Adversarial & Interactive)`);
    console.log(`  ${C.cyan}[5]${C.reset} 10,000-Step Stress Test & Math Audit (Fix 7 Verification)`);
    console.log(`  ${C.cyan}[6]${C.reset} Full Skill Matrix & 2x2 Covariance Inspector`);
    console.log(`  ${C.cyan}[7]${C.reset} Reset Local Sandbox State`);
    console.log(`  ${C.cyan}[0]${C.reset} Exit`);
    console.log(line());

    const choice = (await rl.question(`${C.bold}Select mode (0-7): ${C.reset}`)).trim();
    if (choice === '0' || choice.toLowerCase() === 'q') break;
    else if (choice === '1') await modeAdaptiveQuiz(rl, state);
    else if (choice === '2') await modeWritingStudio(rl, state);
    else if (choice === '3') await modeSandboxSimulator(rl, state);
    else if (choice === '4') await modeNormalizerTester(rl);
    else if (choice === '5') {
      clearScreen();
      printStressReport();
      await pause(rl);
    } else if (choice === '6') await modeInspector(rl, state);
    else if (choice === '7') {
      state = createInitialUserState();
      saveState(state);
      console.log(badge('Sandbox state reset.', 'ok'));
      await pause(rl);
    }
  }

  rl.close();
  console.log(`\n${C.cyan}Goodbye!${C.reset}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
