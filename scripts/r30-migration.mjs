import {PGlite} from '../backend/node_modules/@electric-sql/pglite/dist/index.js';
import {ensureLocalR30} from '../backend/src/services/r29/allocation.js';
import {resolve} from 'node:path';
import {cpSync,mkdtempSync} from 'node:fs';
import assert from 'node:assert/strict';
const copy=mkdtempSync(resolve('.r29-tools','migration-'));
cpSync(resolve(process.argv[2],'pg'),copy,{recursive:true});
const db=new PGlite(copy);
const summary=async()=> {
 const out={};
 for(const table of ['run','attempt','lesson','progress','flag','card']){
   const {rows:[r]}=await db.query('select count(*) n, md5(string_agg(t::text, chr(10) order by t::text)) fingerprint from lab.'+table+' t');
   out[table]=r;
 }
 return out;
};
try {
 const before=await summary();
 assert(+before.attempt.n>0);
 for(let i=0;i<2;i++){
   await ensureLocalR30(db,resolve('Linguafy_R30_Handover/allocation/sql'));
   assert.deepEqual(await summary(),before);
   assert.equal(+(await db.query('select count(*) n from lab.r29_membership_archive')).rows[0].n,10);
   console.log('R30 migration pass',i+1,'unchanged attempts',before.attempt.n,'runs',before.run.n);
 }
} catch(e){ console.error(e.message.slice(0,110));process.exitCode=1; }
finally{await db.close()}
