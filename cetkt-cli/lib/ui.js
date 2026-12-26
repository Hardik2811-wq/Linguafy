// Clean ANSI Terminal UI Helpers (Zero external dependencies)

export const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  italic: '\x1b[3m',
  cyan: '\x1b[36m',
  brightCyan: '\x1b[96m',
  blue: '\x1b[34m',
  green: '\x1b[32m',
  brightGreen: '\x1b[92m',
  yellow: '\x1b[33m',
  brightYellow: '\x1b[93m',
  red: '\x1b[31m',
  brightRed: '\x1b[91m',
  magenta: '\x1b[35m',
  white: '\x1b[97m',
  gray: '\x1b[90m',
  bgBlue: '\x1b[44m',
};

export function clearScreen() {
  process.stdout.write('\x1b[2J\x1b[H');
}

export function line(width = 74, char = '─') {
  return C.gray + char.repeat(width) + C.reset;
}

export function headerBox(title, subtitle = '') {
  const width = 74;
  const top = `${C.cyan}╭${'─'.repeat(width - 2)}╮${C.reset}`;
  const bot = `${C.cyan}╰${'─'.repeat(width - 2)}╯${C.reset}`;
  const padTitle = title.padEnd(width - 4);
  console.log(top);
  console.log(`${C.cyan}│${C.reset} ${C.bold}${C.brightCyan}${padTitle}${C.reset} ${C.cyan}│${C.reset}`);
  if (subtitle) {
    const padSub = subtitle.padEnd(width - 4);
    console.log(`${C.cyan}│${C.reset} ${C.dim}${padSub}${C.reset} ${C.cyan}│${C.reset}`);
  }
  console.log(bot);
}

export function progressBar(fraction, width = 20, color = C.brightCyan) {
  const f = Math.max(0, Math.min(1, fraction));
  const filled = Math.round(f * width);
  const empty = width - filled;
  return `${color}${'█'.repeat(filled)}${C.gray}${'░'.repeat(empty)}${C.reset}`;
}

export function logitToPercent(mu) {
  const p = 1 / (1 + Math.exp(-mu));
  return Math.round(p * 100);
}

export function badge(text, type = 'info') {
  const map = {
    ok: `${C.brightGreen}[${text}]${C.reset}`,
    warn: `${C.brightYellow}[${text}]${C.reset}`,
    err: `${C.brightRed}[${text}]${C.reset}`,
    info: `${C.brightCyan}[${text}]${C.reset}`,
  };
  return map[type] || map.info;
}

export function printSkillSnapshot(skillName, s, diag = null) {
  const recPct = logitToPercent(s.mu_r);
  const prodPct = logitToPercent(s.mu_p);
  const sdR = Math.sqrt(s.sigma_rr).toFixed(3);
  const sdP = Math.sqrt(s.sigma_pp).toFixed(3);
  const rho = (s.sigma_rp / Math.sqrt(s.sigma_rr * s.sigma_pp)).toFixed(3);

  console.log(`\n${C.bold}${C.white}Skill: ${skillName.toUpperCase()}${C.reset} ${C.dim}(attempts: ${s.attempts})${C.reset}`);
  console.log(`  Receptive (Quiz)   ${progressBar(recPct / 100, 18, C.brightCyan)} ${String(recPct).padStart(3)}%  (μ=${s.mu_r.toFixed(3)}, σ=${sdR})`);
  console.log(`  Productive (Write) ${progressBar(prodPct / 100, 18, C.magenta)} ${String(prodPct).padStart(3)}%  (μ=${s.mu_p.toFixed(3)}, σ=${sdP})`);
  console.log(`  Self-Awareness (c) ${progressBar(s.c, 18, C.brightGreen)} ${Math.round(s.c * 100).toString().padStart(3)}%  (ρ=${rho})`);
  console.log(
    `  ${C.dim}Σ = [[${s.sigma_rr.toFixed(4)}, ${s.sigma_rp.toFixed(4)}], [${s.sigma_rp.toFixed(4)}, ${s.sigma_pp.toFixed(4)}]]${C.reset}`
  );
  if (diag) {
    console.log(`  ${C.yellow}Why:${C.reset} ${diag.explanation}`);
    console.log(
      `  ${C.dim}PD=${diag.cov.isPD} | λ_min=${diag.cov.lambdaMin.toFixed(5)} | p_pred=${diag.pPred.toFixed(3)} | w_eff=${diag.wEff.toFixed(2)}${C.reset}`
    );
  }
}
