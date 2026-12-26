import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const r29 = 'd974d0cdab00382ac26adc5b8c1f07cfc4ae3593f6ca55af3bdf92fc8277c2d0';
const r30 = '5d9d4c7d5b0b25db257ee3128b81f5f1d22e3dff77dcb92c49b65740baf29689';

function verifiedScripts(dir) {
  return [
    '88476ef96643f2aa17f27020e79d10aab24a38057d24f698add47da2210c886d',
    'b2b491d28a13b584b354a8eae33fc554e991bd2159f838fe5e3bc824befa35dc',
    '363107048d149c794cc3cb87a8f1fe634678c49606b56ecb76b1014a2123c746',
    '874383d7b5cde2f2d8376bfd8f1b586d525fffcf3a560536e418e7c595cfae7f'
  ].map((hash,i) => {
    const bytes = readFileSync(join(dir, '00'+(i+1)+'.sql'));
    if (sha(bytes) !== hash) throw Error('Invalid R30 allocation seed');
    return bytes.toString().trim().replace(/^begin;/i,'').replace(/commit;$/i,'');
  });
}

async function membership(db) {
  const {rows} = await db.query('select qid,rid,topic,skill,band,bank,pool,form from lab.item order by qid collate "C"');
  return sha(JSON.stringify(rows.map(x=>[x.qid,x.rid,x.topic,x.skill,x.band,x.bank,x.pool,x.form])));
}

export async function assertInventory(db) {
  for (const [table,count] of Object.entries({skill:831,stage:1071,pool:575,item:12410,revision:14684})) {
    const result = await db.query('select count(*) as n from lab.' + table);
    if (Number(result.rows[0].n) !== count) throw Error('Unexpected R30 inventory: ' + table);
  }
  if (await membership(db) !== r30) throw Error('Unexpected R30 allocation');
}

// Read only INSERT blocks from the hash-pinned allocation. Never replay DDL on an existing schema.
async function promote(tx,scripts) {
  for (const table of ['item','revision','editorial']) {
    const sql = scripts[table==='editorial'?3:1];
    const inserts = sql.match(new RegExp('^insert into lab[.]'+table+' values [\\s\\S]*?;$','gm'));
    if (!inserts?.length) throw Error('Missing R30 table');
    await tx.exec('create temp table incoming_'+table+' (like lab.'+table+') on commit drop;');
    await tx.exec(inserts.map(s=>s.replace('insert into lab.', 'insert into incoming_')).join('\n'));
  }
  await tx.exec(`
    create table lab.r29_membership_archive as
      select * from lab.item except select * from incoming_item;
    revoke all on lab.r29_membership_archive from public,anon,authenticated,linguafy_runtime;
    insert into lab.revision select * from incoming_revision on conflict(rid) do nothing;
    insert into lab.editorial select * from incoming_editorial on conflict(rid) do nothing;
    with outgoing as (
      select *,row_number() over(partition by pool,form order by qid) pos from lab.r29_membership_archive
    ), incoming as (
      select *,row_number() over(partition by pool,form order by qid) pos
      from (select * from incoming_item except select * from lab.item) delta
    )
    update lab.item i set qid=n.qid,rid=n.rid,skill=n.skill,band=n.band
    from outgoing o join incoming n using(pool,form,pos) where i.qid=o.qid;
  `);
  const {rows:[check]} = await tx.query(`
    select (select count(*) from lab.r29_membership_archive) archived,
      (select count(*) from lab.editorial) editors,
      exists(select * from incoming_revision except select * from lab.revision) mismatch`);
  if (+check.archived!==10 || +check.editors!==14684 || check.mismatch) throw Error('R30 revision mismatch');
}

export async function ensureLocalR30(db,dir) {
  await db.transaction(async tx => {
    const exists = (await tx.query("select to_regnamespace('lab') as lab")).rows[0].lab;
    if (!exists) {
      const scripts = verifiedScripts(dir);
      await tx.exec('create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);');
      for (const sql of scripts) await tx.exec(sql);
    } else if (await membership(tx)===r29) {
      await promote(tx,verifiedScripts(dir));
    }
    await assertInventory(tx);
  });
}
