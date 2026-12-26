import { chromium } from '../.r29-tools/node_modules/playwright/index.mjs';
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
const api='http://127.0.0.1:44393', web='http://127.0.0.1:4173';
for(const key of ['SUPABASE_URL','LAB_DB_URL','SUPABASE_SERVICE_ROLE_KEY'])assert(!process.env[key]);
process.env.VITE_API_URL=api;
const server=await createServer({server:{hmr:false,host:'127.0.0.1',port:4173,strictPort:true}});
const child=spawn(process.execPath,[resolve('backend/src/index.js')],{cwd:resolve('scripts'),env:{...process.env,PORT:'44393',LINGUAFY_LOCAL_DIR:resolve('.r29-tools/browser-check')},stdio:'inherit'});
let browser;
try {
 await server.listen();
 browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage();
 page.setDefaultTimeout(120000);
 await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:')?r.continue():r.abort());
 page.on('pageerror',e=>console.log('error',e.message.slice(0,90)));
 for(let i=0;i<100;i++){if(await fetch(api+'/health').then(r=>r.ok).catch(()=>false))break;await delay(200)}
 const session=await fetch(api+'/api/auth/signup',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:randomUUID()+'@example.org',password:randomUUID(),name:'Tester'})}).then(r=>r.json());
 assert(session.token);
 // Complete general placement through the real API before entering the guarded workspace.
 const cpv=async (action,body)=>{
   const r=await fetch(api+'/api/placement/'+action,{method:'POST',headers:{
     'content-type':'application/json', authorization:'Bearer '+session.token
   },body:JSON.stringify(body)});
   assert.equal(r.status,200);
   return r.json();
 };
 const entry=await cpv('start',{});
 let turn=entry;
 for(let i=0;i<30;i++){
   turn=await cpv('submit-answer',{session_id:entry.session_id,
     question_id:turn.currentQuestion.id,user_answer_index:0});
 }
 assert(turn.completed);
 await page.addInitScript(s=>{localStorage.setItem('linguafy_token',s.token);localStorage.setItem('linguafy_user',JSON.stringify(s.user))},session);
 await page.goto(web);
 for(const path of ['/backend/src/services/local.js','/src/functions/grammarLabData.json','/Linguafy_R30_Handover/README.md'])assert(!(await fetch(web+path)).ok,path);
 console.log('private files denied');
 const click=async text=>page.getByText(text,{exact:true}).first().click();
 await page.locator('button.nav-link:not(.locked)').filter({hasText:'Grammar lab'}).first().click();console.log('entered lab');
 await click('Grammar Placement Pilot');
 const start=()=>click('Start 36-Item Grammar Placement Pilot');
 console.log('placement selected');await start();
 await page.locator('[aria-label="Question navigator"]').waitFor();
 console.log('session opened');
 for(let i=0;i<36;i++){
   const ids=await page.locator('[data-testid]').evaluateAll(els=>els.map(e=>e.dataset.testid));
   const id=ids.find(x=>/^(opt-|token-avail-|pair-select-|seg-|segment-)/.test(x));
   assert(id);
   if(id.startsWith('pair-')){let j=1;for(const x of ids.filter(x=>x.startsWith('pair-')))await page.getByTestId(x).selectOption({index:j++})}
   else if(id.startsWith('seg-')){for(const x of ids.filter(x=>/^seg-\d+-opt-0$/.test(x)))await page.getByTestId(x).click()}
   else if(id.startsWith('token-')){for(const x of ids.filter(x=>x.startsWith('token-')))await page.locator('[data-testid^="token-avail-"]:enabled').first().click()}
   else await page.getByTestId(id).click();
   if(i===0){await page.getByLabel('Close session').click();await click('Resume placement session');await page.locator('[aria-label="Question navigator"]').waitFor();console.log('reopened')}
   if(i<35)await click('Next \u2192');
 }
 await click('Submit All (36/36)');
 await page.getByText(/Provisional Band:/).first().waitFor();
 console.log('placement result passed');
}finally{await browser?.close();child.kill();await server.close()}
