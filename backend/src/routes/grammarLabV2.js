import { Router } from 'express';
import { check } from '../services/r29/engine.mjs';
import { createR29Runtime } from '../services/r29/runtime.js';

const ACTIONS = new Set([
  'lesson',
  'ack',
  'start',
  'submit',
  'history',
  'cards',
  'progress',
  'flagged',
  'unflag',
  'catalog'
]);

const MAX_BODY_BYTES = 65536;

function sendReply(res, code, value) {
  res.set({
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  return res.status(code).json(value);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const contentLength = Number(req.headers['content-length']);
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      return reject(Object.assign(new Error('too_large'), { httpStatus: 413, errorCode: 'too_large' }));
    }
    const chunks = [];
    let size = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      size += chunk.byteLength;
      if (size > MAX_BODY_BYTES) {
        settled = true;
        req.pause();
        reject(Object.assign(new Error('too_large'), { httpStatus: 413, errorCode: 'too_large' }));
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        const parsed = JSON.parse(raw);
        check(parsed && typeof parsed === 'object' && !Array.isArray(parsed));
        resolve(parsed);
      } catch {
        reject(Object.assign(new Error('invalid'), { httpStatus: 400, errorCode: 'invalid' }));
      }
    });

    req.on('error', () => {
      if (settled) return;
      settled = true;
      reject(Object.assign(new Error('invalid'), { httpStatus: 400, errorCode: 'invalid' }));
    });
  });
}

export function createGrammarLabV2Router(runtime = createR29Runtime()) {
  const router = Router();

  router.all('/:action', async (req, res) => {
    const action = req.params.action;
    if (req.method !== 'POST' || !ACTIONS.has(action)) {
      return sendReply(res, 404, { error: 'route' });
    }

    const contentType = req.headers['content-type']?.split(';')[0]?.trim().toLowerCase();
    if (contentType !== 'application/json') {
      return sendReply(res, 415, { error: 'json_required' });
    }

    const authHeader = req.headers.authorization || '';
    const token = /^Bearer ([^\s]+)$/.exec(authHeader)?.[1];
    if (!token || token.length > 8192) {
      return sendReply(res, 401, { error: 'auth' });
    }

    let uid;
    try {
      uid = await runtime.verifyUser(token);
    } catch (e) {
      if (e?.codeName === 'draft_release_blocked' || e?.codeName === 'draft_staging_unconfigured') {
        return sendReply(res, 503, { error: e.codeName });
      }
      if (e?.codeName === 'route') {
        return sendReply(res, 404, { error: 'route' });
      }
      return sendReply(res, 503, { error: 'auth_unavailable' });
    }
    if (!uid) {
      return sendReply(res, 401, { error: 'auth' });
    }

    let body;
    if (req.body && typeof req.body === 'object' && !Array.isArray(req.body) && req.readableEnded) {
      const byteLen = Buffer.byteLength(JSON.stringify(req.body), 'utf8');
      if (byteLen > MAX_BODY_BYTES) {
        return sendReply(res, 413, { error: 'too_large' });
      }
      body = req.body;
    } else {
      try {
        body = await readJsonBody(req);
      } catch (e) {
        return sendReply(res, e.httpStatus || 400, { error: e.errorCode || 'invalid' });
      }
    }

    try {
      const result = await runtime.execute(uid, action, body);
      return sendReply(res, 200, result);
    } catch (e) {
      if (e?.codeName) {
        const status =
          e.codeName === 'unknown_session' ? 404 :
          e.codeName === 'invalid' ? 400 :
          (e.codeName === 'draft_release_blocked' || e.codeName === 'draft_staging_unconfigured') ? 503 :
          e.codeName === 'route' ? 404 :
          409;
        return sendReply(res, status, { error: e.codeName });
      }
      console.error('[grammar-lab-v2] internal error:', e?.code || 'unclassified');
      return sendReply(res, 500, { error: 'internal' });
    }
  });

  router.use((_req, res) => sendReply(res, 404, { error: 'route' }));

  return { router, runtime };
}

const defaultInstance = createGrammarLabV2Router();
export default defaultInstance.router;
export const defaultRuntime = defaultInstance.runtime;
