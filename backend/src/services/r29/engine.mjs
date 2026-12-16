import {randomInt,randomUUID} from 'node:crypto'
import {isDeepStrictEqual as equal} from 'node:util'
export const bands=['A1','A2','B1','B2','C1','C2'], day=86400000
export function check(ok,code='invalid'){if(!ok)throw Object.assign(new Error(code),{codeName:code})}
export function shuffle(xs){
 const a=xs.slice()
 for(let i=a.length-1;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}
 return a
}
export function project(q){
 const map={},content={}
 function mask(xs,ordered=false){
  const out=xs.map(x=>{
   const id=randomUUID()
   map[id]=x.id
   return {id,...(x.text!==undefined?{text:x.text}:{}),...(x.options?{options:mask(x.options)}:{})}
  })
  return ordered?out:shuffle(out)
 }
 for(const k of ['options','tokens','segments','left_items','right_items'])if(q.content[k])content[k]=mask(q.content[k],k==='segments')
 return {item:{id:randomUUID(),format:q.format_id,prompt:q.prompt,content},map}
}
function object(x,keys){check(x && typeof x==='object'&&!Array.isArray(x)&&equal(Object.keys(x).sort(),keys.slice().sort()))}
const unique=a=>new Set(a).size===a.length
function canonical(r,q){
 const k=Object.keys(q.answer_keys[0])[0], c=q.content
 object(r,[k])
 const v=r[k],has=(xs,id)=>typeof id==='string'&&xs.some(x=>x.id===id)
 if(k==='option_id'){check(has(c.options,v));return v}
 check(Array.isArray(v)&&v.length>0)
 if(['pairs','replacements'].includes(k)){
  const pair=k==='pairs', left=pair?c.left_items:c.segments,[a,b]=pair?['left_id','right_id']:['segment_id','option_id']
  check(left.length===v.length)
  const result=v.map(x=>{
   object(x,[a,b]);check(has(left,x[a]))
   check(has(pair?c.right_items:left.find(y=>y.id===x[a]).options,x[b]))
   return [x[a],x[b]]
  })
  check(unique(v.map(x=>x[a]))&&(!pair||unique(v.map(x=>x[b]))))
  return result.sort((x,y)=>x[0].localeCompare(y[0]))
 }
 const ids=k==='token_ids'?c.tokens:k==='segment_ids'?c.segments:c.options
 check(unique(v)&&v.every(x=>has(ids,x))&&(k!=='token_ids'||v.length===ids.length))
 return k==='token_ids'?v:v.slice().sort()
}
export function translate(r,map){
 function get(s){check(typeof s==='string'&&Object.hasOwn(map,s));return map[s]}
 object(r,Object.keys(r??{}));check(Object.keys(r).length===1)
 const [k,v]=Object.entries(r)[0]
 return {[k]:Array.isArray(v)?v.map(x=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).map(([a,b])=>[a,get(b)])):get(x)):get(v)}
}
export function grade(q,answer,map){
 const raw=translate(answer,map),r=canonical(raw,q)
 return {raw,correct:q.answer_keys.some(a=>equal(canonical(a,q),r))}
}
export function placement(events){
 const scores=bands.map(b=>events.filter(e=>e.band===b))
 check(scores.every(a=>a.length===6),'incomplete')
 const totals=scores.map(a=>a.filter(e=>e.correct).length)
 const status=totals.map(x=>x>=5?'strong':x===4?'borderline':'unsupported')
 let n=0
 while(n<6&&totals[n]>=5)n++
 return {totals,status,provisional:bands[n-1]??null,next:bands[n]??null,recheck:totals.slice(n+1).some(x=>x>=5),calibrated:false}
}
export function group(xs,key){
 const m=new Map()
 for(const e of xs){const k=key(e);if(!m.has(k))m.set(k,[]);m.get(k).push(e)}
 return m
}
export const scope=e=>e.skill+'/'+e.band
// Stable ordering for persisted and newly submitted events; ties within one run use revision ID.
// All real events have at, session and rid. Missing fields are tolerated for synthetic fixtures.
const cmpText=(a,b)=>String(a??'')<String(b??'')?-1:String(a??'')>String(b??'')?1:0
export function orderHistory(H){
 return H.slice().sort((a,b)=>(a.at??0)-(b.at??0)||cmpText(a.session,b.session)||cmpText(a.rid,b.rid))
}
export function mastery(history,now){
 history=orderHistory(history)
 const xs=history.filter(x=>x.mode==='exercise').slice(-10)
 const pct=xs.length?100*xs.filter(x=>x.correct).length/xs.length:null
 const ready=xs.length===10&&pct>=80&&new Set(xs.map(x=>Math.floor(x.at/day))).size>=2
 const due=ready?xs.at(-1).at+3*day:null
 const review=ready&&history.filter(x=>x.mode==='review'&&x.at>=due).at(-1)
 return {pct,n:xs.length,mastered:!!review?.correct,due:ready&&!review?due:null,reviewFailed:!!review&&!review.correct,weak:(pct!==null&&pct<60)||!!review&&!review.correct}
}
export function snapshot(cat,H,now){
 H=orderHistory(H)
 const seen=new Set(H.map(e=>e.rid)),seenQuestions=new Set(H.map(e=>e.qid).filter(Boolean)),passed=new Set(H.filter(e=>e.pass&&e.pool&&e.mode==='exercise').map(e=>e.pool))
 const minis=new Set(H.filter(e=>e.pass&&e.mode==='mini').map(e=>e.topic))
 const open=p=>minis.has(p.topic)&&(!p.prev||passed.has(p.prev))
 const train=H.filter(e=>!['placement','level'].includes(e.mode))
 const skills=Object.fromEntries([...group(train,scope)].map(([k,v])=>[k,mastery(v,now)]))
 const wrong=H.filter(e=>!e.correct&&cat.topics[e.topic]?.active)
 const repeated=[...group(wrong.filter(e=>!['placement','level'].includes(e.mode)).slice(-50),scope)].filter(([,v])=>v.length>=3).map(([k])=>k)
 const byTopic=group(H,e=>e.topic)
 const topics=Object.values(cat.topics).filter(t=>t.active).map(t=>{
  const events=byTopic.get(t.id)||[], errors=events.filter(x=>!x.correct)
  const pools=cat.pools.filter(p=>p.topic===t.id)
  const pending=pools.find(p=>!passed.has(p.id))
  const assessed=events.filter(e=>e.mode==='exercise').slice(-10)
  const rate=assessed.length?assessed.filter(x=>x.correct).length/assessed.length:null
  const failed=new Set(events.filter(x=>x.mode==='mini'&&!x.pass).map(e=>e.session)).size
  const due=errors.length?errors.at(-1).at+[1,3,7][Math.min(2,errors.length-1)]*day:null
  return {id:t.id,title:t.title,mini:minis.has(t.id),next:!minis.has(t.id)?'mini':pending?.id??null,passed:pools.filter(p=>passed.has(p.id)).length,total:pools.length,rate,errors:errors.length,prerequisites:failed>=2||errors.length?t.prereqs:[],returnAt:due,mastered:t.scopes.length>0&&t.scopes.every(k=>skills[k]?.mastered)}
 })
 const recommendations=topics.filter(t=>t.errors&&!t.mastered).sort((a,b)=>Number(b.returnAt<=now)-Number(a.returnAt<=now)||(a.rate??.5)-(b.rate??.5)||b.errors-a.errors).slice(0,5)
 const levels=bands.map(b=>{
  const ts=Object.values(cat.topics).filter(t=>t.active&&t.scopes.some(k=>k.endsWith('/'+b)))
  const done=ts.filter(t=>t.scopes.filter(k=>k.endsWith('/'+b)).every(k=>skills[k]?.mastered)).length
  const passed=H.some(e=>e.mode==='level'&&e.band===b&&e.pass)
  return {band:b,topics:ts.length,done,eligible:!!ts.length&&done*5>=ts.length*4,passed}
 })
 const last=H.filter(e=>e.mode==='placement').at(-1)
 const estimate=last?placement(H.filter(e=>e.session===last.session)):null
 const level=Math.max(...levels.filter(x=>x.passed).map(x=>bands.indexOf(x.band)),estimate&&!estimate.recheck?bands.indexOf(estimate.provisional):-1)
 const ielts=level>=2?cat.ielts.map(a=>({...a,topics:topics.filter(t=>cat.topics[t.id].scopes.some(k=>a.skills.includes(k.split('/')[0]))).map(t=>t.id)})):[]
 const review=Object.keys(skills).filter(k=>skills[k].due!==null&&skills[k].due<=now)
 const roadmap=[],visited=new Set()
 function visit(t){
  if(!t||visited.has(t.id)||t.mastered)return
  visited.add(t.id)
  for(const id of cat.topics[t.id].prereqs)visit(topics.find(x=>x.id===id))
  roadmap.push(t.id)
 }
 for(const t of [...recommendations,...topics.filter(x=>x.next&&x.mini),...topics])visit(t)
 const refresh=[...group(train.filter(e=>!e.correct),scope)].map(([k,v])=>({scope:k,errors:v.length,sureErrors:v.filter(e=>e.confidence==='sure').length,card:cat.cards[k],topic:v.at(-1).topic})).sort((a,b)=>b.errors-a.errors)
 const days=[...group(train,e=>new Date(e.at).toISOString().slice(0,10))].map(([date,v])=>({date,sessions:new Set(v.map(x=>x.session)).size,answered:v.length,elapsedMs:[...group(v,e=>e.session).values()].reduce((n,x)=>n+Math.max(0,x[0].at-(x[0].started??x[0].at)),0)}))
 const activity={days,questions:train.length,topics:new Set(train.map(e=>e.topic)).size,sessions:new Set(train.map(e=>e.session)).size,elapsedMs:days.reduce((n,x)=>n+x.elapsedMs,0)}
 return {seen,seenQuestions,open,view:{roadmap,refresh,activity,estimate,topics,recommendations,skills,repeated,levels,ielts,review}}
}
export function select(cat,H,mode,target,now){
 H=orderHistory(H)
 const {seen,seenQuestions,open,view}=snapshot(cat,H,now)
 const fresh=q=>!seen.has(q.rid)&&!seenQuestions.has(q.qid)
 let qs
 if(mode==='placement'){
  qs=bands.flatMap(b=>{
   const a=shuffle(cat.place.filter(q=>q.band===b&&fresh(q))).slice(0,6)
   check(a.length===6,'reserve_exhausted');return a
  })
 }else if(mode==='mini'){
  qs=cat.mini.filter(q=>q.topic===target);check(qs.length===5,'unsupported')
 }else if(mode==='exercise'){
  const pool=cat.pools.find(p=>p.id===target)
  check(pool&&open(pool),'locked')
  const parts=[1,2].map(i=>cat.practice.filter(q=>q.pool===target&&q.form===i))
  const last=H.filter(e=>e.pool===target&&e.mode==='exercise').at(-1)
  const rank=a=>a.filter(fresh).length*2+Number(!a.some(q=>q.rid===last?.rid))
  qs=shuffle(parts).sort((a,b)=>rank(b)-rank(a))[0];check(qs.length===10)
 }else if(mode==='mixer'){
  const sets=view.recommendations.map(t=>shuffle(cat.practice.filter(q=>q.topic===t.id&&open(cat.index[q.pool]))).sort((a,b)=>Number(fresh(b))-Number(fresh(a)))).filter(x=>x.length).slice(0,3)
  check(sets.length,'no_weak_topics')
  qs=[]
  while(qs.length<10&&sets.some(a=>a.length))for(const a of sets)if(a.length&&qs.length<10)qs.push(a.shift())
  check(qs.length===10,'insufficient')
  return qs
 }else if(mode==='review'){
  check(view.review.includes(target),'not_due')
  qs=shuffle(cat.practice.filter(q=>fresh(q)&&scope(q)===target&&open(cat.index[q.pool]))).slice(0,1)
  check(qs.length===1,'equivalent_exhausted')
 }else if(mode==='level'){
  check(view.levels.some(x=>x.band===target&&x.eligible&&!x.passed),'locked')
  qs=[...group(shuffle(cat.practice.filter(q=>fresh(q)&&q.band===target)),q=>q.skill).values()].map(a=>a[0]).slice(0,20)
  check(qs.length===20,'reserve_exhausted')
 }else check(false)
 return shuffle(qs)
}
export function outcome(mode,events){
 const score=events.filter(e=>e.correct).length
 if(mode==='mixer')return {score,pass:null,action:'review_errors'}
 if(mode==='placement')return {estimate:placement(events),pass:null}
 const pass=score>=({mini:2,exercise:7,review:1,level:15})[mode]
 return {score,pass,action:mode==='mini'&&!pass?'reexplain':pass?'advance':'practise'}
}
