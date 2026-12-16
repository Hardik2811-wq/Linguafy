import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { isSupabaseConfigured } from '../../config.js';
import { ensureLocalR30, assertInventory } from './allocation.js';
import { local, localDir } from '../local.js';
import { check } from './engine.mjs';
import { catalog, handle } from './service.mjs';
import {
  R29_TOPIC_METADATA,
  LEGACY_TO_R29_FAMILIES,
  UNMATCHED_LEGACY_TOPICS
} from './topicMetadata.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../../..');
const UUID_RE = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function resolveSqlDir(env = process.env) {
  const candidates = [
    env.LAB_R30_SQL_DIR,
    path.join(REPO_ROOT, 'Linguafy_R30_Handover', 'allocation', 'sql'),
    path.join(REPO_ROOT, 'allocation', 'sql')
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, '001.sql')) && fs.existsSync(path.join(dir, '004.sql'))) {
      return dir;
    }
  }
  return null;
}

/**
 * Build a safe read-only public catalog projection from server catalog + non-keyed metadata.
 * Never returns revision bodies, answer_keys, prompts, or editorial records.
 */
export function buildPublicCatalog(cat, mode) {
  const poolsByTopic = new Map();
  for (const pool of cat.pools) {
    if (!poolsByTopic.has(pool.topic)) poolsByTopic.set(pool.topic, []);
    poolsByTopic.get(pool.topic).push({ id: pool.id, prev: pool.prev || null });
  }
  const miniCountByTopic = new Map();
  for (const q of cat.mini) {
    miniCountByTopic.set(q.topic, (miniCountByTopic.get(q.topic) || 0) + 1);
  }
  const practiceCountByTopic = new Map();
  for (const q of cat.practice) {
    practiceCountByTopic.set(q.topic, (practiceCountByTopic.get(q.topic) || 0) + 1);
  }

  const topics = Object.values(cat.topics)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((t) => {
      const meta = R29_TOPIC_METADATA[t.id] || {};
      return {
        id: t.id,
        title: t.title,
        family: meta.family || 'Other',
        active: Boolean(t.active),
        disposition: meta.disposition || (t.active ? 'assessed_existing' : 'unassessed'),
        linkedTopics: meta.linkedTopics || [],
        reason: meta.reason || '',
        prereqs: t.prereqs || [],
        scopes: t.scopes || [],
        pools: poolsByTopic.get(t.id) || [],
        miniCount: miniCountByTopic.get(t.id) || 0,
        practiceCount: practiceCountByTopic.get(t.id) || 0
      };
    });

  return {
    status: {
      baseline: 'R30',
      draft: true,
      pilot: true,
      unapproved: true,
      runtimeMode: mode
    },
    counts: {
      totalTopics: topics.length,
      revisions: 14684,
      practiceStages: new Set(cat.practice.map(q => q.skill+'/'+q.band)).size,
      activeTopics: topics.filter((t) => t.active).length,
      unassessedTopics: topics.filter((t) => !t.active).length,
      pools: cat.pools.length,
      placementItems: cat.place.length,
      miniItems: cat.mini.length,
      practiceItems: cat.practice.length
    },
    topics,
    ielts: cat.ielts || [],
    legacyMapping: {
      mapped: LEGACY_TO_R29_FAMILIES,
      unmatched: UNMATCHED_LEGACY_TOPICS
    }
  };
}

export function isDraftV2Enabled(env = process.env) {
  if (env.NODE_ENV === 'production') return false;
  if (String(env.GRAMMAR_LAB_V2_ENABLED || '').toLowerCase() === 'false') return false;
  return true;
}

function buildPgSslConfig(connectionString, env) {
  const parsed = new URL(connectionString);
  const isLoopback = ['localhost', '127.0.0.1', '::1'].includes(parsed.hostname);
  if (isLoopback && parsed.searchParams.get('sslmode') !== 'require') {
    return false;
  }
  return {
    rejectUnauthorized: env.LAB_DB_SSL_REJECT_UNAUTHORIZED !== 'false'
  };
}

export function createR29Runtime(env = process.env, { customPgliteFactory } = {}) {
  let pgPool = null;
  let pgCatalog = null;
  let pgRoleChecked = false;

  let pglitePromise = null;
  let pgliteCatalog = null;
  let pgliteQueue = Promise.resolve();

  const isHostedMode = () => Boolean(env.LAB_DB_URL || isSupabaseConfigured());

  function assertAllowed() {
    if (env.NODE_ENV === 'production') {
      throw Object.assign(new Error('draft_release_blocked'), { codeName: 'draft_release_blocked', status: 503 });
    }
    if (String(env.GRAMMAR_LAB_V2_ENABLED || '').toLowerCase() === 'false') {
      throw Object.assign(new Error('route'), { codeName: 'route', status: 404 });
    }
    if (isHostedMode()) {
      if (env.LAB_ENV !== 'isolated-draft-staging') {
        throw Object.assign(new Error('draft_release_blocked'), { codeName: 'draft_release_blocked', status: 503 });
      }
      const pubKey = env.PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY;
      if (!env.SUPABASE_URL || !pubKey || !env.LAB_DB_URL) {
        throw Object.assign(new Error('draft_staging_unconfigured'), { codeName: 'draft_staging_unconfigured', status: 503 });
      }
      const base = new URL(env.SUPABASE_URL);
      check(base.protocol === 'https:');
    } else if (env.LAB_ENV && env.LAB_ENV !== 'isolated-draft-staging') {
      throw Object.assign(new Error('draft_release_blocked'), { codeName: 'draft_release_blocked', status: 503 });
    }
  }

  async function verifyUser(token) {
    assertAllowed();
    if (isHostedMode()) {
      // Strictly verify Supabase access tokens; never fall back to local-* identities.
      const base = new URL(env.SUPABASE_URL);
      const pubKey = env.PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY;
      const r = await fetch(new URL('/auth/v1/user', base), {
        headers: { apikey: pubKey, authorization: `Bearer ${token}` },
        redirect: 'error',
        signal: AbortSignal.timeout(5000)
      });
      if (!r.ok) return null;
      const user = await r.json();
      return typeof user?.id === 'string' && UUID_RE.test(user.id) ? user.id.toLowerCase() : null;
    }

    // Local development only (no Supabase / LAB_DB_URL configured)
    if (!token.startsWith('local-')) return null;
    const user = local.resolve(token);
    if (!user?.id || !UUID_RE.test(user.id)) return null;
    return user.id.toLowerCase();
  }

  async function getPool() {
    if (!pgPool) {
      pgPool = new Pool({
        connectionString: env.LAB_DB_URL,
        max: 6,
        connectionTimeoutMillis: 5000,
        ssl: buildPgSslConfig(env.LAB_DB_URL, env)
      });
    }
    return pgPool;
  }

  async function getPglite() {
    if (!pglitePromise) {
      pglitePromise = (async () => {
        const sqlDir = resolveSqlDir(env);
        if (!sqlDir) {
          throw Object.assign(new Error('R30 allocation SQL directory not found for local PGlite staging.'), { status: 503 });
        }
        fs.mkdirSync(localDir, { recursive: true });
        const db = customPgliteFactory ? await customPgliteFactory() : new PGlite(path.join(localDir,'pg'));
        try {
          await ensureLocalR30(db,sqlDir);
        } catch (error) {
          await db.close();
          throw error;
        }
        pgliteCatalog = await catalog(db);
        return db;
      })().catch((err) => {
        pglitePromise = null;
        throw err;
      });
    }
    return pglitePromise;
  }

  async function runHosted(uid, action, body, now) {
    const pool = await getPool();
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query('set local role linguafy_runtime');
      await client.query("set local statement_timeout='8s'");
      if (!pgRoleChecked) {
        const { rows: [r] } = await client.query('select current_user as role, rolbypassrls from pg_roles where rolname = current_user');
        if (!r || r.role !== 'linguafy_runtime' || r.rolbypassrls) {
          throw Object.assign(new Error('runtime_role_invalid'), { status: 503 });
        }
        pgRoleChecked = true;
      }
      if (!pgCatalog) await assertInventory(client);
      pgCatalog ??= await catalog(client);
      const result = action === 'catalog'
        ? buildPublicCatalog(pgCatalog, 'hosted-postgres')
        : await handle(client, pgCatalog, uid, action, body, now);
      await client.query('commit');
      return result;
    } catch (e) {
      await client.query('rollback').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }

  async function runLocalPglite(uid, action, body, now) {
    const execTask = async () => {
      const db = await getPglite();
      // Register local dev user UUID in synthetic auth.users before role switch
      await db.query('insert into auth.users(id) values ($1) on conflict do nothing', [uid]);
      return db.transaction(async (tx) => {
        await tx.query('set local role linguafy_runtime');
        await tx.query("set local statement_timeout='8s'");
        if (action === 'catalog') {
          return buildPublicCatalog(pgliteCatalog, 'local-pglite-draft');
        }
        return handle(tx, pgliteCatalog, uid, action, body, now);
      });
    };
    const next = pgliteQueue.then(execTask, execTask);
    pgliteQueue = next.catch(() => {});
    return next;
  }

  async function execute(uid, action, body, now = Date.now()) {
    assertAllowed();
    return isHostedMode()
      ? runHosted(uid, action, body, now)
      : runLocalPglite(uid, action, body, now);
  }

  async function close() {
    if (pgPool) {
      await pgPool.end();
      pgPool = null;
    }
    if (pglitePromise) {
      const db = await pglitePromise.catch(() => null);
      if (db?.close) await db.close();
      pglitePromise = null;
      pgliteCatalog = null;
    }
  }

  return {
    isHostedMode,
    assertAllowed,
    verifyUser,
    execute,
    close
  };
}
