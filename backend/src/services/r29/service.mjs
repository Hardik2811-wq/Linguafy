import {randomUUID} from 'node:crypto'
import {check,scope,project,grade,snapshot,select,outcome,group} from './engine.mjs'
export async function catalog(db){
 const read=async s=>(await db.query(s)).rows
 const topics=Object.fromEntries((await read('select * from lab.topic')).map(t=>[t.id,{...t,prereqs:[],scopes:[]}]))
 const pools=await read('select * from lab.pool order by id')
 for(const {src,dst} of await read('select * from lab.edge'))if(topics[src].active)topics[dst].prereqs.push(src)
 const qs=await read('select * from lab.item order by qid')
 const practice=qs.filter(x=>x.pool),mini=qs.filter(x=>x.bank==='mini_check'),place=qs.filter(x=>x.bank==='placement')
 for(const x of practice)if(!topics[x.topic].scopes.includes(scope(x)))topics[x.topic].scopes.push(scope(x))
 const lessons=await read('select skill,band,card,supplement from lab.stage join lab.skill on skill=id')
 const cards=Object.fromEntries(lessons.map(x=>[scope(x),x]))
 return {topics,pools,index:Object.fromEntries(pools.map(p=>[p.id,p])),practice,mini,place,cards,ielts:await read('select * from lab.ielts order by id')}
}
const validId=x=>typeof x==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x)
const reserved=m=>['placement','level'].includes(m)
export async function handle(db,cat,uid,action,data={},now=Date.now()){
 const read=async(s,...args)=>(await db.query(s,args)).rows
 check(validId(uid),'auth')
 uid=uid.toLowerCase() // UUID equality and advisory lock must use the same identity.
 await read("select set_config('lab.uid',$1,true)",uid)
 await read("select pg_advisory_xact_lock(hashtextextended($1,0))",uid)
 const {target='',mode}=data
 check(typeof target==='string'&&target.length<80)
 if(action==='flagged')return read(`select f.rid,r.body->>'prompt' as prompt,r.body->'content' as content,r.body->>'format_id' as format from lab.flag f join lab.revision r using(rid) where uid=$1 order by created desc`,uid)
 if(action==='unflag'){
  check(typeof data.rid==='string')
  await read('delete from lab.flag where uid=$1 and rid=$2',uid,data.rid)
  return {ok:true}
 }
 if(action==='cards'){
  return read(`select c.rid,c.misses,r.body->'prompt' as prompt,r.body->'content' as content,r.body->'format_id' as format,a.answer,r.body->'explanation' as explanation,r.body->'concept_ids' as concept_ids,r.body->>'primary_skill_id' as skill,r.body->>'target_cefr' as band,r.body->>'topic_id' as topic,r.body->'rule_ids' as rule_ids
  from lab.card c join lab.attempt a using(uid,session,rid) join lab.revision r using(rid) join lab.run s on s.id=c.session
  where c.uid=$1 and s.mode in ('exercise','mini','review','mixer') order by s.finished desc,c.rid limit 50 offset $2`,uid,Number.isSafeInteger(data.offset)&&data.offset>0?data.offset:0)
 }
 if(action==='lesson'){
  check(Object.hasOwn(cat.topics,target)&&cat.topics[target].active,'unsupported')
  const keys=[...new Set([...cat.mini.filter(q=>q.topic===target).map(scope),...cat.topics[target].scopes])]
  return keys.map(k=>cat.cards[k])
 }
 if(action==='ack'){
  check(Object.hasOwn(cat.topics,target)&&cat.topics[target].active)
  await read('insert into lab.lesson values($1,$2,$3) on conflict(uid,topic) do update set seen_at=excluded.seen_at',uid,target,now)
  return {ok:true}
 }
 const H=await read(`select a.rid,a.session,a.correct,a.confidence,r.started::float8 as started,r.mode,r.finished::float8 as at,(r.result->>'pass')::boolean as pass,d.entry->'q'->>'qid' as qid,d.entry->'q'->>'topic' as topic,d.entry->'q'->>'skill' as skill,d.entry->'q'->>'band' as band,d.entry->'q'->>'pool' as pool
 from lab.attempt a join lab.run r on r.id=a.session and r.uid=a.uid
 cross join lateral jsonb_array_elements(r.delivery) as d(entry)
 where a.uid=$1 and d.entry->'q'->>'rid'=a.rid order by r.finished,a.session,a.rid`,uid)
 if(action==='progress'){
  const acknowledged=await read('select topic from lab.lesson where uid=$1',uid)
  const [pending]=await read('select mode,target,expires::float8 as expires from lab.run where uid=$1 and finished is null and expires>$2 order by started desc limit 1',uid,now)
  return {...snapshot(cat,H,now).view,acknowledged:acknowledged.map(x=>x.topic),pending:pending??null}
 }
 if(action==='history')return read('select id,mode,target,finished,result from lab.run where uid=$1 and finished is not null order by finished desc limit 50',uid)
 if(action==='start'){
  const [active]=await read('select * from lab.run where uid=$1 and finished is null and expires>$2 order by started desc limit 1',uid,now)
  const expose=x=>({session:x.id,expires:Number(x.expires),mode:x.mode,target:x.target,items:x.delivery.map(y=>y.item)})
  if(active)return expose(active)
  if(mode==='mini')check((await read('select 1 from lab.lesson where uid=$1 and topic=$2',uid,target)).length,'lesson_required')
  const selected=select(cat,H,mode,target,now)
  // Adapt order only. Keep R29's unseen draw and six items per band.
  if(mode==='placement' && H.length){
   const {estimate,recommendations}=snapshot(cat,H,now).view
   const focus=estimate?.next || estimate?.provisional
   const weak=new Set(recommendations.map(t=>t.id))
   const priority=q=>Number(q.band===focus)*2+Number(weak.has(q.topic))
   selected.sort((a,b)=>priority(b)-priority(a))
  }
  const bodies=new Map((await read('select rid,body from lab.revision where rid=any($1::text[])',selected.map(q=>q.rid))).map(x=>[x.rid,x.body]))
  const delivery=selected.map(q=>({q,...project(bodies.get(q.rid))}))
  const id=randomUUID(),expires=now+3600000
  await read('insert into lab.run(id,uid,mode,target,started,expires,delivery) values($1,$2,$3,$4,$5,$6,$7)',id,uid,mode,target,now,expires,JSON.stringify(delivery))
  return expose({id,expires,mode,target,delivery})
 }
 check(action==='submit'&&validId(data.session))
 const [s]=await read('select * from lab.run where id=$1 and uid=$2 for update',data.session,uid)
 check(s,'unknown_session')
 if(s.result)return s.result
 check(Number(s.expires)>now,'expired')
 const answers=data.answers
 check(answers&&typeof answers==='object'&&!Array.isArray(answers)&&Object.keys(answers).length===s.delivery.length,'incomplete')
 if(data.flags!==undefined)check(!reserved(s.mode)&&Array.isArray(data.flags)&&data.flags.every(k=>s.delivery.some(x=>x.item.id===k)))
 if(data.confidence!==undefined)check(data.confidence&&typeof data.confidence==='object'&&!Array.isArray(data.confidence)&&Object.keys(data.confidence).every(k=>s.delivery.some(x=>x.item.id===k)))
 const events=[],feedback=[]
 for(const {item,map,q} of s.delivery){
  check(Object.hasOwn(answers,item.id),'incomplete')
  const [{body}]=await read('select body from lab.revision where rid=$1',q.rid)
  const {correct,raw}=grade(body,answers[item.id],map)
  events.push({...q,mode:s.mode,session:s.id,correct,at:now})
  const confidence=data.confidence?.[item.id]??null
  check([null,'sure','not sure'].includes(confidence))
  await read('insert into lab.attempt values($1,$2,$3,$4,$5,$6)',uid,s.id,q.rid,JSON.stringify(raw),correct,confidence)
  events.at(-1).confidence=confidence
  events.at(-1).started=Number(s.started)
  if(!reserved(s.mode)&&data.flags?.includes(item.id))await read('insert into lab.flag values($1,$2,$3,$4) on conflict do nothing',uid,q.rid,s.id,now)
  if(!reserved(s.mode)){
   feedback.push({id:item.id,correct,explanation:body.explanation})
   if(!correct)await read('insert into lab.card values($1,$2,$3,1) on conflict(uid,rid) do update set session=excluded.session,misses=lab.card.misses+1',uid,q.rid,s.id)
  }
 }
 const result=outcome(s.mode,events)
 if(!reserved(s.mode))result.feedback=feedback
 for(const e of events)e.pass=result.pass
 const view=snapshot(cat,H.concat(events),now).view
 if(s.mode==='mini'&&!result.pass&&new Set(H.filter(x=>x.mode==='mini'&&x.topic===s.target&&!x.pass).map(x=>x.session)).size)result.action='reexplain_and_suggest_prerequisite'
 await read('update lab.run set result=$1,finished=$2 where id=$3',JSON.stringify(result),now,s.id)
 await read('insert into lab.progress values($1,$2,$3) on conflict(uid) do update set updated=excluded.updated,state=excluded.state',uid,now,JSON.stringify(view))
 return result
}
