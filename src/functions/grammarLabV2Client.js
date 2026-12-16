import { getApiBaseUrl, getToken } from '../api.js';

const V2_ACTIONS = new Set([
  'catalog',
  'progress',
  'lesson',
  'ack',
  'start',
  'submit',
  'cards',
  'history',
  'flagged',
  'unflag'
]);

const ERROR_MESSAGES = {
  auth: 'Please sign in with an active session to use Grammar Lab.',
  auth_unavailable: 'Authentication service is temporarily unavailable.',
  draft_release_blocked: 'Draft Grammar Lab v2 is blocked in production mode.',
  draft_staging_unconfigured: 'Isolated draft staging configuration is incomplete.',
  lesson_required: 'Complete and acknowledge the lesson before starting this Quick Check.',
  locked: 'Complete prerequisite stages before unlocking this activity.',
  unknown_session: 'This practice session was not found or belongs to another account.',
  expired: 'This session has expired. Start a new session to continue.',
  incomplete: 'Please answer every question before submitting.',
  invalid: 'One or more responses are malformed or missing.',
  equivalent_exhausted: 'Unseen review items for this skill are exhausted. Mastery cannot advance without an unseen review item.',
  reserve_exhausted: 'No unseen reserve items remain for this assessment mode.',
  no_weak_topics: 'No weak topics yet. Complete a topic Quick Check or exercise first.',
  insufficient: 'Not enough eligible practice items to build a 10-item mixer.',
  not_due: 'Spaced review is not due yet for this skill.',
  unsupported: 'This topic is not active in the assessed R30 draft bank.',
  too_large: 'Submission payload exceeds the 64 KB limit.'
};

export function isGrammarLabV2FeatureEnabled() {
  return String(import.meta.env.VITE_GRAMMAR_LAB_V2 ?? 'true').toLowerCase() !== 'false';
}

export function normalizeConfidence(value) {
  if (value === 'not_sure' || value === 'not sure') return 'not sure';
  if (value === 'sure') return 'sure';
  return undefined;
}

export function normalizeConfidenceMap(confidenceMap = {}) {
  const out = {};
  for (const [itemId, val] of Object.entries(confidenceMap || {})) {
    const normalized = normalizeConfidence(val);
    if (normalized) out[itemId] = normalized;
  }
  return out;
}

export function formatV2Error(err) {
  const code = err?.code || err?.message;
  return ERROR_MESSAGES[code] || err?.message || 'Unable to complete Grammar Lab request.';
}

export function createGrammarLabV2Client(getAccessToken = getToken) {
  async function post(action, data = {}) {
    if (!V2_ACTIONS.has(action)) {
      throw Object.assign(new Error('route'), { status: 404, code: 'route' });
    }
    const token = await getAccessToken();
    if (!token) {
      throw Object.assign(new Error('auth'), { status: 401, code: 'auth' });
    }
    const response = await fetch(`${getApiBaseUrl()}/api/grammar-lab/v2/${action}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(data),
      cache: 'no-store',
      redirect: 'error'
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const code = payload?.error || `http_${response.status}`;
      throw Object.assign(new Error(code), { status: response.status, code });
    }
    return payload;
  }

  return {
    catalog: () => post('catalog', {}),
    progress: () => post('progress', {}),
    lesson: (target) => post('lesson', { target }),
    ack: (target) => post('ack', { target }),
    start: (mode, target = '') => post('start', { mode, target }),
    submit: (session, answers, options = {}) => {
      const body = { session, answers };
      const confidence = normalizeConfidenceMap(options.confidence);
      if (Object.keys(confidence).length) body.confidence = confidence;
      if (Array.isArray(options.flags) && options.flags.length) body.flags = options.flags;
      return post('submit', body);
    },
    cards: (offset = 0) => post('cards', { offset }),
    history: () => post('history', {}),
    flagged: () => post('flagged', {}),
    unflag: (rid) => post('unflag', { rid })
  };
}

export const grammarLabV2Client = createGrammarLabV2Client();
