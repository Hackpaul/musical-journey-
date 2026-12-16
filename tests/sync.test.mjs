import test from 'node:test';
import assert from 'node:assert/strict';
import {canAdvance, highest, login, reconcile} from '../web/sync.mjs';
import {setupSync} from '../web/sync-ui.mjs';

const session = {project:'piano-demo', key:'webkey', uid:'alice', refresh:'token'};
const token = {user_id:'alice', refresh_token:'rotated', id_token:'bearer'};
const doc = n => ({fields:{lastCompletedLevel:{integerValue:String(n)}},updateTime:'2026-01-01T00:00:00Z'});
const course = Array.from({length:400}, (_,i) => ({id:'lesson'+(i+1)}));
function simulate(t, ...replies) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({url, ...options});
    const data = replies.shift();
    assert.notEqual(data, undefined, 'unexpected network request');
    if (data instanceof Error) throw data;
    return Response.json(data, {status:typeof data==='number' ? data : 200});
  });
  return calls;
}

test('only passing grades count in course order', () => {
  assert.equal(highest(course, {}), 0);
  assert.equal(highest(course, {lesson10:{pitch:80},lesson9:{pitch:99},lesson11:{pitch:79}}), 10);
});

test('password is only used at sign-in', async t => {
  const calls = simulate(t, {localId:'alice',refreshToken:'token'});
  assert.deepEqual(await login(session.project,session.key,'a@example.org','secret'),session);
  assert.equal(calls.length,1);
  assert.equal(calls[0].url.includes('secret'),false);
});

test('first pass creates exactly one field with a create precondition', async t => {
  const calls = simulate(t,token,404,doc(42));
  assert.equal(await reconcile(session,42,400,x=>assert.equal(x,'rotated')),42);
  assert.match(calls[2].url,/piano\/alice\?currentDocument.exists=false$/);
  assert.deepEqual(JSON.parse(calls[2].body),{fields:doc(42).fields});
  assert.equal(calls[2].headers.Authorization,'Bearer bearer');
});

test('newer cloud value and equal value cause no writes', async t => {
  const calls = simulate(t,token,doc(400),token,doc(400));
  for(const local of [1,400]) assert.equal(await reconcile(session,local,400,()=>{}),400);
  assert.equal(calls.length,4);
});

test('conflicting update retries from the new maximum', async t => {
  const calls = simulate(t,token,doc(1),409,token,doc(8));
  await assert.rejects(reconcile(session,5,400,()=>{}),/409/);
  assert.match(calls[2].url,/currentDocument.updateTime=/);
  assert.equal(await reconcile(session,5,400,()=>{}),8);
});

test('malformed data and permission failures never overwrite the document', async t => {
  const calls = simulate(t,token,doc(401),token,403);
  await assert.rejects(reconcile(session,10,400,()=>{}),/Invalid level/);
  await assert.rejects(reconcile(session,10,400,()=>{}),/403/);
  assert.equal(calls.length,4);
});

test('offline passes retry on reconnect, disconnect stops requests', async t => {
  const calls = simulate(t,new Error('offline'),token,doc(2),doc(42));
  const fields = {}, events = {};
  let saved = JSON.stringify({...session,level:2});
  globalThis.document = {getElementById:id=>fields[id]??={}};
  globalThis.localStorage = {getItem:()=>saved,setItem:(_,v)=>saved=v,removeItem:()=>saved=null};
  globalThis.window = {addEventListener:(name,fn)=>events[name]=fn};
  t.after(()=>{delete globalThis.document;delete globalThis.localStorage;delete globalThis.window;});
  const opened = [];
  setupSync(course,()=>({lesson42:{pitch:90}}),n=>opened.push(n));
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(fields.syncStatus.textContent,/pending/);
  await events.online();
  assert.equal(JSON.parse(saved).level,42);
  assert.equal(opened.at(-1),42);
  fields.syncOff.onclick();
  assert.equal(saved,null);
  await events.online();
  assert.equal(calls.length,4);
});

test('delayed sync only advances an untouched idle lesson', () => {
  assert.equal(canAdvance(1,1,'idle',42,0,false),true);
  assert.equal(canAdvance(1,2,'idle',42,0,false),false);
  assert.equal(canAdvance(1,1,'idle',42,55,false),false);
  assert.equal(canAdvance(1,1,'idle',42,0,true),false);
  for(const phase of ['wait','count','real','demo','done'])
    assert.equal(canAdvance(1,1,phase,42,0,false),false);
});

test('sync ships with Firebase web settings and empty account fields', async () => {
  const {readFile} = await import('node:fs/promises');
  const html = await readFile(new URL('../web/index.html', import.meta.url), 'utf8');
  const input = id => html.match(new RegExp('<input id="' + id + '"[^>]*>'))[0];
  assert.match(input('syncProject'), /value="piano-sight-reading-552a9"/);
  assert.match(input('syncKey'), /value="AIza[\w-]{35}"/);
  for (const id of ['syncEmail', 'syncPassword']) assert.doesNotMatch(input(id), /value=/);
});
