import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {createServer} from 'vite';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {project,translate,grade} from '../backend/src/services/r29/engine.mjs';

const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
try {
  const {default:Question,isAnswerComplete,FORMAT_META}=await vite.ssrLoadModule('/src/functions/GrammarLabQuestion.jsx');
  const seen=new Set();
  const db=new DatabaseSync('Linguafy_R30_Handover/allocation/Linguafy_R30_trial.sqlite',{readOnly:true});
  const bank=db.prepare('select body from draft_history join candidate using(qid,rid)').all();
  db.close();
  assert.equal(bank.length,12410);
  for(const {body:line} of bank){
    const q=JSON.parse(line);
    const {item,map}=project(q);
    const inverse=Object.fromEntries(Object.entries(map).map(([id,key])=>[key,id]));
    const value=translate(q.answer_keys[0],inverse);
    assert(!isAnswerComplete(item,null));
    assert(isAnswerComplete(item,value),item.format);
    assert(grade(q,value,map).correct);
    if(!seen.has(item.format)){
      const markup=renderToStaticMarkup(createElement(Question,{item,value:null,onChange:()=>{}}));
      assert(markup.includes('data-testid'),item.format);
      seen.add(item.format);
    }
  }
  assert.equal(seen.size,11);
  assert.equal(Object.keys(FORMAT_META).length,11);
  console.log('11 React format renders, all R30 canonical response shapes passed');
}finally{await vite.close()}
