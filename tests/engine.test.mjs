import test from 'node:test';import assert from 'node:assert/strict';import {WaitEngine,RealEngine,midiMessage,pitchName} from '../web/engine.mjs';
const lesson={stage:7,ticks:12,events:[{tick:0,pitches:[60,64],duration:4},{tick:4,pitches:[],duration:4},{tick:8,pitches:[60],duration:4}],notes:[{tick:0,pitch:60,duration:4},{tick:0,pitch:64,duration:8},{tick:4,pitch:null,duration:4},{tick:8,pitch:60,duration:4}]};
test('wait engine requires simultaneous chord pitches and fresh onsets',()=>{let w=new WaitEngine(lesson);assert.equal(w.input(60,true),'partial');w.input(60,false);assert.equal(w.input(64,true),'partial');assert.equal(w.input(60,true),'correct');assert.equal(w.index,2);assert.equal(w.input(60,true),undefined);w.input(60,false);assert.equal(w.input(60,true),'correct');assert.equal(w.done,true);assert.equal(w.result().pitch,100)});
test('wrong pitch is recorded and does not advance',()=>{let w=new WaitEngine(lesson);assert.equal(w.input(61,true),'wrong');assert.equal(w.index,0);assert.equal(w.errors,1)});
test('real-time onset, duration and chord scoring',()=>{let r=new RealEngine(lesson,60);r.input(60,true,0);r.input(64,true,0);r.input(60,false,1000);r.input(64,false,2000);r.input(60,true,2000);r.input(60,false,3000);assert.deepEqual(r.finish(3000),{pitch:100,timing:100,rhythm:100,chords:100,correct:3,errors:0,complete:true});});
test('timing and extra pitches penalized, unmatched notes not counted',()=>{let r=new RealEngine(lesson,60);r.input(60,true,800);r.input(60,false,1000);assert.equal(r.finish(3000).pitch,0)});
test('MIDI messages support channel variants, zero velocity and sustain',()=>{assert.deepEqual(midiMessage([0x92,60,90]),{kind:'on',pitch:60,velocity:90});assert.equal(midiMessage([0x90,60,0]).kind,'off');assert.equal(midiMessage([0x81,60,40]).kind,'off');assert.deepEqual(midiMessage([0xb3,64,127]),{kind:'pedal',down:true});assert.deepEqual(midiMessage([0xb3,64,0]),{kind:'pedal',down:false});assert.equal(midiMessage([0xf8]),null);assert.equal(pitchName(60),'C4')});
test('overlapping notes are evaluated independently in real time',()=>{let r=new RealEngine(lesson,60);r.input(60,true,0);r.input(64,true,0);r.input(60,false,1000);r.input(64,false,2000);assert.equal(r.targets[1].release,2000);assert.equal(r.targets[0].release,1000)});

import {readFileSync} from 'node:fs';
import {playableNotes} from '../web/engine.mjs';
import {readProgress} from '../web/progress.mjs';
const course=JSON.parse(readFileSync(new URL('../web/course.json',import.meta.url)));

test('all 400 scores accept one press per distinct onset and sequential mouse clicks',()=>{
 assert.equal(course.length,400);
 for(const l of course){
  const w=new WaitEngine(l),r=new RealEngine(l,l.tempo);
  for(const e of l.events){
   for(const p of e.pitches){
    w.input(p,true,true);
    w.input(p,false);
    r.input(p,true,e.tick*r.duration);
    r.input(p,false,e.tick*r.duration+1);
   }
  }
  assert.ok(w.done,l.id);
  assert.equal(w.result().pitch,100,l.id);
  assert.equal(r.finish(l.ticks*r.duration).errors,0,l.id);
 }
});
test('shared pitches sustain until a fresh strike, without mutating the score',()=>{
 const notes=[{tick:0,pitch:60,duration:2},{tick:0,pitch:60,duration:8},{tick:4,pitch:60,duration:2}];
 assert.deepEqual(playableNotes(notes).map(n=>n.duration),[4,2]);
 assert.equal(notes[0].duration,2);
});
test('old progress keeps first attempts and restores previous passing results',()=>{
 const fail={pitch:0,mode:'real'},pass={pitch:80,mode:'wait'};
 const saved={first:{'00-01':fail,'00-02':pass},complete:{'00-01':fail,'00-02':fail}};
 const state=readProgress(saved,course);
 assert.deepEqual(state.first,saved.first);
 assert.deepEqual(state.complete,{'00-02':pass});
 assert.deepEqual(readProgress(JSON.parse(JSON.stringify(state)),course),state);
 assert.throws(()=>readProgress({index:400},course));
 assert.throws(()=>readProgress({complete:{unknown:pass}},course));
});

import {selectInput,isThrough} from '../web/midi.mjs';
test('prefer a connected instrument over Linux loopback, even when loopback is first',()=>{
 const loop={id:'14',name:'Midi Through Port-0'};
 const keyboard={id:'24',name:'Digital Keyboard MIDI 1'};
 const other={id:'25',name:'Other USB keyboard'};
 assert.equal(isThrough(loop),true);
 assert.equal(selectInput([loop,keyboard]),keyboard);
 assert.equal(selectInput([loop,keyboard,other],'25'),other);
 assert.equal(selectInput([loop],'24'),undefined);
 assert.equal(selectInput([loop],'14'),loop);
});

test('cursor holds a released chord through silence and mistakes, then skips rests',()=>{
 const moves=[];
 const w=new WaitEngine(lesson,i=>moves.push(i));
 w.input(60,true);
 w.input(64,true);
 assert.equal(w.index,2);
 assert.equal(w.visibleIndex,0);
 w.input(60,false);
 w.input(61,true);
 assert.deepEqual(moves,[]);
 w.input(64,false);
 w.input(61,false);
 w.input(62,true);
 w.input(62,false);
 assert.deepEqual(moves,[]);
 w.input(60,true);
 assert.deepEqual(moves,[2]);
 assert.equal(w.done,true);
 assert.equal(w.visibleIndex,2);
});

test('cursor follows legato attacks without jumping ahead or doubling back',()=>{
 const events=[60,62,64].map(p=>({pitches:[p]}));
 const w=new WaitEngine({events});
 w.input(60,true);
 assert.equal(w.visibleIndex,0);
 w.input(62,true);
 assert.equal(w.visibleIndex,1);
 w.input(60,false);
 assert.equal(w.visibleIndex,1);
 w.input(62,false);
 assert.equal(w.visibleIndex,1);
 w.input(64,true);
 assert.equal(w.visibleIndex,2);
});

test('every course event keeps the cursor after release until the next matching note-on',()=>{
 for(const l of course){
  const w=new WaitEngine(l);
  for(const [i,e] of l.events.entries()){
   for(const pitch of e.pitches){
    w.input(pitch,true,true);
    assert.equal(w.visibleIndex,i,l.id);
    w.input(pitch,false);
    assert.equal(w.visibleIndex,i,l.id);
   }
  }
  assert.ok(w.done,l.id);
 }
});
