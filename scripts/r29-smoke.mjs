import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const env={...process.env,PORT:'44391',HOST:'127.0.0.1',LINGUAFY_LOCAL_DIR:resolve('.r29-tools',randomUUID()),NODE_ENV:'test'};
for(const key of ['SUPABASE_URL','LAB_DB_URL','SUPABASE_SERVICE_ROLE_KEY'])assert(!env[key]);
const url='http://127.0.0.1:'+env.PORT;
let child;
async function boot(){
  child=spawn(process.execPath,[resolve('backend/src/index.js')],{cwd:resolve('scripts'),env,stdio:'inherit'});
  for(let i=0;i<100;i++){
    await delay(150);
    if(child.exitCode!==null) throw Error('boot failed');
    if(await fetch(url+'/health').then(r=>r.ok).catch(()=>false))return;
  }
  throw Error('timeout');
}
async function stop(){
  if(child.exitCode===null){const done=once(child,'exit');child.kill();await done;}
}
async function post(action,body={},token='',status=200){
  const r=await fetch(url+'/api/'+(action.includes('/')?action:'grammar-lab/v2/'+action),{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)});
  const x=await r.json();
  assert.equal(r.status,status,action+' '+r.status+' '+x.error);
  assert(!/"(correctAnswer|correct_answer|answer_keys|solutions|password|hash|delivery)"\s*:/.test(JSON.stringify(x)));
  return x;
}
function answer({content:c,format:f}){
  if(c.tokens)return {token_ids:c.tokens.map(x=>x.id)};
  if(c.left_items)return {pairs:c.left_items.map((x,i)=>({left_id:x.id,right_id:c.right_items[i].id}))};
  if(f==='QF-006')return {replacements:c.segments.map(x=>({segment_id:x.id,option_id:x.options[0].id}))};
  if(c.segments)return {segment_ids:[c.segments[0].id]};
  return f==='QF-002'?{option_ids:[c.options[0].id]}:{option_id:c.options[0].id};
}
try{
  await boot();
  const account={email:'one@example.org',name:'Test',password:randomUUID()};
  const a=await post('auth/signup',account,'',201);
  const b=await post('auth/signup',{...account,email:'two@example.org'},'',201);
  const api=(name,data,status)=>post(name,data,a.token,status);
  await post('progress',{},'local-'+a.user.id,401);
  for(const path of ['auth/me','user/progress','drills/grammar','vocabulary/daily']){
    const response=await fetch(url+'/api/'+path,{headers:{authorization:'Bearer '+a.token}});
    assert.equal(response.status,200,path);
  }
  const cpv=await api('placement/start',{});
  assert.equal(cpv.totalQuestions,30);
  const answerCPV={session_id:cpv.session_id,question_id:cpv.currentQuestion.id,user_answer_index:0};
  await post('placement/submit-answer',answerCPV,b.token,404);
  let next=await api('placement/submit-answer',answerCPV);
  await api('placement/submit-answer',answerCPV,409);
  for(let n=2;n<=30;n++){
    assert.equal(next.questionNumber,n);
    answerCPV.question_id=next.currentQuestion.id;
    next=await api('placement/submit-answer',answerCPV);
  }
  assert(next.completed);
  await api('placement/submit-answer',answerCPV,404);
  const generalLevel=next.results.finalLevel;
  console.log('auth, general placement, vocabulary, drills and dashboard passed');
  const cat=await api('catalog');
  console.log(cat.counts);
  assert.equal(cat.status.baseline,'R30');
  assert.equal(cat.counts.practiceStages,1069);
  assert.deepEqual([cat.counts.practiceItems,cat.counts.miniItems,cat.counts.placementItems],[11500,460,450]);
  const topic=cat.topics.find(t=>t.active&&t.pools.length);
  const target=topic.id;
  assert((await api('lesson',{target})).length);
  await api('start',{mode:'mini',target},409);
  await api('ack',{target});
  let retries=0;
  for(const [mode,target,n] of [['mini',topic.id,5],['exercise',topic.pools.find(p=>!p.prev).id,10],['placement','',36]]){
    for(;;){
    const start=()=>api('start',{mode,target});
    const [s,t]=await Promise.all([start(),start()]);
    assert.deepEqual(s,t);assert.equal(s.items.length,n);
    const body={session:s.session,answers:Object.fromEntries(s.items.map(x=>[x.id,answer(x)]))};
    if(mode!=='placement')body.flags=[s.items[0].id];
    await post('submit',body,b.token,404);
    await api('submit',{session:s.session,answers:{}},409);
    const submit=()=>api('submit',body);
    const [x,y]=await Promise.all([submit(),submit()]);
    assert.deepEqual(x,y);
    if(mode==='placement')assert(x.estimate);
    if(mode==='mini'&&!x.pass){assert(++retries<40);continue;}
    console.log(mode,'passed');break;
    }
  }
  assert.equal((await api('history')).length,3+retries);
  assert.equal((await post('history',{},b.token)).length,0);
  const flags=await api('flagged');assert(flags.length>=2);
  await api('unflag',{rid:flags[0].rid});
  await api('cards');
  const progress=await api('progress');
  const pending=await api('start',{mode:'placement'});
  assert.equal((await api('progress')).pending.mode,'placement');
  await stop();await boot();
  assert.deepEqual(await api('start',{mode:'placement'}),pending);
  assert((await api('progress')).acknowledged.includes(target));
  assert.equal((await post('auth/login',account)).user.id,a.user.id);
  assert.equal((await api('history')).length,3+retries);
  assert.deepEqual((await api('progress')).estimate,progress.estimate);
  const profile=await fetch(url+'/api/auth/me',{headers:{authorization:'Bearer '+a.token}}).then(r=>r.json());
  assert.equal(profile.user.level,generalLevel);
  console.log('restart and general level separation passed');
}finally{await stop()}
