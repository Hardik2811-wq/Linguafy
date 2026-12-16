import { DatabaseSync } from 'node:sqlite';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Only generate the local navigation projection. Existing customized metadata is preserved.
const source = new URL('../Linguafy_R30_Handover/allocation/Linguafy_R30_trial.sqlite', import.meta.url);
const db = new DatabaseSync(fileURLToPath(source), { readOnly: true });
const rows = db.prepare('SELECT topic_id, family, disposition, linked_topics, reason FROM topic_inventory_overlay').all();
db.close();
if (rows.length !== 113) throw Error('Unexpected R30 topic inventory');
const metadata = Object.fromEntries(rows.map(row => [row.topic_id, {
  family: row.family, disposition: row.disposition, reason: row.reason,
  linkedTopics: (row.linked_topics || '').split('|').filter(Boolean)
}]));
const target = new URL('../backend/src/services/r29/topicMetadata.js', import.meta.url);
try {
  writeFileSync(target, 'export const R29_TOPIC_METADATA = ' + JSON.stringify(metadata) +
    ';\nexport const LEGACY_TO_R29_FAMILIES = {};\nexport const UNMATCHED_LEGACY_TOPICS = [];\n', { flag: 'wx' });
} catch (err) {
  if (err.code !== 'EEXIST') throw err;
  console.log('Keeping existing topic metadata.');
}
