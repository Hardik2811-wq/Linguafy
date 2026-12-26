import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV_PATH = path.resolve(__dirname, '..', '.env');

let cachedKey = null;

function loadEnvSilent() {
  if (cachedKey !== null) return cachedKey;
  if (process.env.GROQ_API_KEY) {
    cachedKey = process.env.GROQ_API_KEY.trim();
    return cachedKey;
  }
  try {
    if (fs.existsSync(ENV_PATH)) {
      const raw = fs.readFileSync(ENV_PATH, 'utf8');
      for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx === -1) continue;
        const k = trimmed.slice(0, eqIdx).trim();
        const v = trimmed.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
        if (k === 'GROQ_API_KEY' && v) {
          cachedKey = v;
          return cachedKey;
        }
      }
    }
  } catch {
    // Silent fallback
  }
  cachedKey = '';
  return cachedKey;
}

export function getGroqApiKey() {
  return loadEnvSilent();
}

export function isGroqConfigured() {
  return Boolean(loadEnvSilent());
}
