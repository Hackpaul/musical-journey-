import {playableNotes,WaitEngine,RealEngine,midiMessage,pitchName} from './engine.mjs?v=2';
import {selectInput,isThrough} from './midi.mjs';
const $=id=>document.getElementById(id), courseResponse=await fetch('course.json',{cache:'no-store',signal:AbortSignal.timeout(15000)});
if(!courseResponse.ok)throw Error('Course HTTP '+courseResponse.status);
const course=await courseResponse.json(), hasAlsa=courseResponse.headers.get('X-Raw-Midi')==='alsa';
const stages=[...new Set(course.map(e=>e.stage))];import {readProgress} from './progress.mjs';
import {canAdvance} from './sync.mjs';
import {setupSync} from './sync-ui.mjs';
const storageKey='piano-sight-v1';
let state=readProgress({},course);
try{state=readProgress(JSON.parse(localStorage.getItem(storageKey)||'{}'),course)}catch{}
let lesson,index,wait,real,phase='idle',frame=0,timers=[],startTime=0,pedal=false,midiAccess=null,midiPort=null;let generation=0;let pressed=new Set(),keys=new Map(),pointerKeys=new Map();function save(){
 try{localStorage.setItem(storageKey,JSON.stringify(state));}
 catch{$('storageWarning').hidden=false;}
}
$('backup').onclick=()=>{
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([JSON.stringify(state)],{type:'application/json'}));
 link.download='piano-progress.json';
 link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
$('restore').onclick=()=>$('progressFile').click();
$('progressFile').onchange=async e=>{
 const file=e.target.files[0];
 e.target.value='';
 if(!file)return;
 let restored;
 try{
  if(file.size>2000000)throw Error();
  const data=JSON.parse(await file.text());
  if(!data.first||!data.complete||!data.theory||!Number.isInteger(data.index))throw Error();
  restored=readProgress(data,course);
 }catch{alert('Invalid piano progress file. Your progress is unchanged.');return;}
 if(!confirm('Replace your current progress with this backup?'))return;
 state=restored;
 $('courseDialog').close();
 load(state.index);
 syncLevel();
 connectWeb();
};
const soundSwitch=$('pianoSound');
const soundKey='piano-sight-sound';
try{soundSwitch.checked=localStorage.getItem(soundKey)!=='off';}catch{}
class Piano{
 constructor(){this.cache=new Map();this.voices=new Map();this.sustained=new Set();}
 async init(){if(!this.ctx){this.ctx=new AudioContext({latencyHint:'interactive'});this.gain=this.ctx.createGain();this.gain.gain.value=.68;this.pianoBus=this.ctx.createGain();this.pianoBus.gain.value=soundSwitch.checked?1:0;this.pianoBus.connect(this.gain);this.comp=this.ctx.createDynamicsCompressor();this.gain.connect(this.comp).connect(this.ctx.destination);}await this.ctx.resume();}
 async sample(p,v){let layer=v<78?55:100,k=`${p}-${layer}`;if(!this.cache.has(k))this.cache.set(k,fetch(`audio/${k}.wav`).then(r=>r.arrayBuffer()).then(b=>this.ctx.decodeAudioData(b)).catch(e=>{this.cache.delete(k);throw e;}));return this.cache.get(k);}
 async warm(ps){if(!soundSwitch.checked||!this.ctx)return;await Promise.allSettled([...new Set(ps)].flatMap(p=>[this.sample(p,55),this.sample(p,100)]));}
 async on(p,v=85,source='live'){if(!soundSwitch.checked)return;let k=source+':'+p;this.off(p,source,true);let voice={};this.voices.set(k,voice);let b;try{await this.init();if(this.voices.get(k)!==voice)return;b=await this.sample(p,v)}catch{return}if(this.voices.get(k)!==voice)return;let n=this.ctx.createBufferSource(),g=this.ctx.createGain();n.buffer=b;g.gain.value=Math.min(1.2,.35+v/115);n.connect(g).connect(this.pianoBus);voice.n=n;voice.g=g;n.onended=()=>{if(this.voices.get(k)===voice)this.voices.delete(k);};n.start();}
 off(p,source='live',force=false){let k=source+':'+p,v=this.voices.get(k);if(!v)return;if(source==='live'&&pedal&&!force){this.sustained.add(p);return;}this.voices.delete(k);this.sustained.delete(p);if(v.n){let t=this.ctx.currentTime;v.g.gain.cancelScheduledValues(t);v.g.gain.setTargetAtTime(0,t,.045);try{v.n.stop(t+.23)}catch{}}}
 releasePedal(){for(let p of [...this.sustained])if(!pressed.has(p))this.off(p,'live',true);this.sustained.clear();}
 silence(source){for(let k of [...this.voices.keys()]){let [s,p]=k.split(':');if(!source||s===source)this.off(+p,s,true);}}
 click(){if(!this.ctx)return;let o=this.ctx.createOscillator(),g=this.ctx.createGain();o.frequency.value=880;g.gain.setValueAtTime(.045,this.ctx.currentTime);g.gain.exponentialRampToValueAtTime(.001,this.ctx.currentTime+.045);o.connect(g).connect(this.ctx.destination);o.start();o.stop(this.ctx.currentTime+.05);}
}
const audio=new Piano();
soundSwitch.onchange=()=>{
 const enabled=soundSwitch.checked;
 if(audio.pianoBus){
  const gain=audio.pianoBus.gain;
  gain.cancelScheduledValues(audio.ctx.currentTime);
  gain.setTargetAtTime(enabled?1:0,audio.ctx.currentTime,.004);
 }
 if(enabled)unlock();
 else audio.silence();
 try{localStorage.setItem(soundKey,enabled?'on':'off');}catch{}
};
function unlock(){audio.init().then(()=>audio.warm(lesson.notes.filter(n=>n.pitch!==null).map(n=>n.pitch))).catch(()=>{});}document.addEventListener('pointerdown',()=>{if(!audio.ctx&&lesson)unlock()},{once:true});
function makeKeyboard(){let white=0;for(let p=21;p<=108;p++){let b=[1,3,6,8,10].includes(p%12),el=document.createElement('button');el.className='key'+(b?' black':'')+(p===60?' middle':'');el.dataset.pitch=p;el.setAttribute('aria-label',pitchName(p));if(b)el.style.left=`${white/52*100-.575}%`;else{white++;if(p%12===0){let s=document.createElement('span');s.textContent=p===60?'C4':pitchName(p);el.append(s);}}el.addEventListener('pointerdown',e=>{e.preventDefault();el.setPointerCapture(e.pointerId);pointerKeys.set(e.pointerId,p);input(p,true,85,e.pointerType==="mouse")});for(let event of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(event,e=>{if(pointerKeys.get(e.pointerId)===p){pointerKeys.delete(e.pointerId);input(p,false,0)}});$('keyboard').append(el);keys.set(p,el);}}makeKeyboard();
function cursor(i){clearCollected();index=Math.max(0,Math.min(i,lesson.events.length-1));let e=lesson.events[index];$('cursor').style.left=`${lesson.anchors[index]}%`;$('cursor').style.display='block';$('position').textContent=`Position ${index+1} / ${lesson.events.length}`;let hint=$('hints').value;$('eventLabel').textContent=hint==='off'?'Read the highlighted position':e.pitches.length?e.pitches.map(pitchName).join(' + '):'Rest';for(let [p,el] of keys)el.classList.toggle('hint',hint==='keys'&&e.pitches.includes(p)&&phase!=='demo');}
function clearCollected(){for(const el of keys.values())el.classList.remove('collected');}
function clearTimers(){clearCollected();cancelAnimationFrame(frame);for(let t of timers)clearTimeout(t);timers=[];audio.silence('demo');for(let [p,el] of keys)if(!pressed.has(p))el.classList.remove('down');}
function later(fn,ms){timers.push(setTimeout(fn,Math.max(0,ms)));}
function stop(){generation++;clearTimers();phase='idle';real=null;$('start').disabled=false;$('message').textContent='Ready. Start practice or select a key.';}
function load(i,showTheory=false){stop();state.index=Math.max(0,Math.min(i,course.length-1));lesson=course[state.index];save();$('stage').textContent=`Stage ${lesson.stage} · ${lesson.objective}`;$('title').textContent=lesson.title;$('objective').textContent=lesson.firstRead?'First-read study · Try without listening first.':lesson.style+' · '+lesson.objective;$('count').textContent=`${state.index+1} / ${course.length} · ${Object.keys(state.complete).length} completed`;$('fill').style.width=`${Object.keys(state.complete).length/course.length*100}%`;$('scoreTitle').textContent=lesson.title;$('scoreMeta').textContent=`${lesson.key} · ${lesson.beats}/4 · ♩ = ${lesson.tempo}`;$('score').src=lesson.image;$('notation').style.maxWidth=`${Math.min(1100,300*lesson.aspect)}px`;$('bpm').value=lesson.tempo;$('hints').value=lesson.hints;$('prev').disabled=state.index===0;$('next').disabled=state.index===course.length-1;$('result').hidden=true;wait=new WaitEngine(lesson,cursor);cursor(wait.index);$('message').textContent=lesson.firstRead?'Read the score silently, then start.':'Play the highlighted notes. Start practice when ready.';if(audio.ctx)audio.warm(lesson.notes.filter(n=>n.pitch!==null).map(n=>n.pitch));if(showTheory&&!state.theory[lesson.stage])openTheory();}
function finish(result){clearTimers();phase='done';$('start').disabled=false;let first=!(lesson.id in state.first);if(first)state.first[lesson.id]={...result,mode:$('mode').value,previewed:!!state.preview?.[lesson.id]};if(result.pitch>=80)state.complete[lesson.id]={...result,mode:$('mode').value};save();if(result.pitch>=80)syncLevel();$('count').textContent=`${state.index+1} / ${course.length} · ${Object.keys(state.complete).length} completed`;$('fill').style.width=`${Object.keys(state.complete).length/course.length*100}%`;$('result').hidden=false;$('result').textContent=`Pitch ${result.pitch}%`+(result.timing!==undefined?` · Timing ${result.timing}% · Duration ${result.rhythm}%`:'')+(result.chords!==undefined&&result.chords!==null?` · Chords ${result.chords}%`:'');$('message').textContent=result.pitch>=80?'Complete — continue or practise again.':'Attempt complete — repeat slowly or continue.';$('next').focus();}
function begin(){generation++;clearTimers();$('result').hidden=true;unlock();wait=new WaitEngine(lesson,cursor);cursor(wait.index);if($('mode').value==='wait'){phase='wait';$('message').textContent='Play the highlighted pitch or chord.';$('start').disabled=true;return;}let bpm=Math.max(30,Math.min(180,+$('bpm').value||lesson.tempo)),beat=60000/bpm;real=new RealEngine(lesson,bpm);phase='count';$('start').disabled=true;for(let b=0;b<lesson.beats;b++)later(()=>{$('message').textContent=`Count-in: ${b+1}`;audio.click();},b*beat);later(()=>{phase='real';startTime=performance.now();$('message').textContent='Keep the pulse and read ahead.';let lastBeat=-1;function tick(now){if(phase!=='real')return;let ms=now-startTime,beatIndex=Math.floor(ms/beat);if(beatIndex!==lastBeat){lastBeat=beatIndex;if($('metro').checked)audio.click();}let p=real.index(ms);if(p!==index)cursor(p);if(ms>=lesson.ticks*real.duration+real.tolerance){finish(real.finish(ms));return;}frame=requestAnimationFrame(tick);}frame=requestAnimationFrame(tick);},lesson.beats*beat);}
function input(p,down,v,mouse=false){if(!keys.has(p))return;let el=keys.get(p);if(down){if(pressed.has(p))return;pressed.add(p);el.classList.add('down');audio.on(p,v).catch(()=>{});if(phase==='idle'&&$('mode').value==='wait'){generation++;wait=new WaitEngine(lesson,cursor);cursor(wait.index);phase='wait';$('start').disabled=true;}if(phase==='wait'){let result=wait.input(p,true,mouse);if(result==='wrong'){el.classList.add('wrong');$('message').textContent='Not that pitch — check the staff.';}else if(result==='partial'){
 el.classList.toggle('collected',mouse);
 $('message').textContent=mouse?'Click the remaining notes of this chord.':'Add the remaining chord notes.';
}else if(result==='correct'){
 clearCollected();
 $('message').textContent='Correct.';
}if(wait.done)finish(wait.result());}else if(phase==='real')real.input(p,true,performance.now()-startTime);}else{pressed.delete(p);el.classList.remove('down','wrong');audio.off(p);if(phase==='wait')wait.input(p,false);if(phase==='real')real.input(p,false,performance.now()-startTime);}}
async function demo(){if(lesson.firstRead&&!state.first[lesson.id]&&!confirm('This is a first-read exercise. Hearing it now will mark this attempt as previewed. Continue?'))return;stop();let token=generation;await audio.init();await audio.warm(lesson.notes.filter(n=>n.pitch!==null).map(n=>n.pitch));if(token!==generation)return;state.preview={...state.preview,[lesson.id]:true};save();phase='demo';let tick=60000/Math.max(30,Math.min(180,+$('bpm').value||lesson.tempo))/4;$('message').textContent='Demonstration playback';for(let [i,e] of lesson.events.entries())later(()=>cursor(i),e.tick*tick);for(let n of playableNotes(lesson.notes)){later(()=>{audio.on(n.pitch,80,'demo');keys.get(n.pitch)?.classList.add('down');},n.tick*tick);later(()=>{audio.off(n.pitch,'demo');if(!pressed.has(n.pitch))keys.get(n.pitch)?.classList.remove('down');},(n.tick+n.duration)*tick);}later(()=>{stop();for(let [p,k] of keys)if(!pressed.has(p))k.classList.remove('down');cursor(0);},lesson.ticks*tick+250);}
function openTheory(){$('theoryTitle').textContent=lesson.objective;$('theoryText').textContent=lesson.theory;$('theoryScore').src=lesson.image;$('theoryKeys').textContent='Opening position: '+lesson.events.find(e=>e.pitches.length)?.pitches.map(pitchName).join(' + ');$('theoryDialog').showModal();}function theoryDone(){state.theory[lesson.stage]=true;save();$('theoryDialog').close();}
$('theoryBtn').onclick=openTheory;$('theoryGo').onclick=theoryDone;$('theoryHear').onclick=()=>{$('theoryDialog').close();demo();};for(let b of document.querySelectorAll('[data-close]'))b.onclick=()=>$(b.dataset.close).close();$('prev').onclick=()=>load(state.index-1);$('next').onclick=()=>load(state.index+1,true);$('restart').onclick=()=>load(state.index);$('start').onclick=begin;$('play').onclick=demo;$('stop').onclick=()=>{stop();for(let [p,k] of keys)if(!pressed.has(p))k.classList.remove('down');};$('mode').onchange=()=>{stop();wait=new WaitEngine(lesson,cursor);cursor(wait.index);};$('hints').onchange=()=>cursor(index);$('bpm').onchange=()=>{if(phase!=='idle')stop();};
for(let s of stages){let o=document.createElement('option');o.value=s;o.textContent=`Stage ${s} · ${course.find(e=>e.stage===s).objective}`;$('stageSelect').append(o);}function list(){let s=+$('stageSelect').value;$('lessonList').replaceChildren();for(let [i,e] of course.entries())if(e.stage===s){let b=document.createElement('button');b.className=i===state.index?'current':'';b.textContent=`${state.complete[e.id]?'✓ ':''}${e.title}`;b.onclick=()=>{$('courseDialog').close();load(i,true);};$('lessonList').append(b);}}$('stageSelect').onchange=list;$('courseBtn').onclick=()=>{$('stageSelect').value=lesson.stage;list();$('courseDialog').showModal();};
function midi(bytes){let m=midiMessage(bytes);if(!m)return;
 if(m.kind==='on')$('midiActivity').textContent='MIDI · '+pitchName(m.pitch);
if(m.kind==='pedal'){pedal=m.down;if(!pedal)audio.releasePedal();}else input(m.pitch,m.kind==='on',m.velocity);}
function releaseInput(){
 for(const p of [...pressed])input(p,false,0);
 pedal=false;
 audio.releasePedal();
}
let explicitThrough=false;
let rawDevices=[],activeInput='',connectionVersion=0;
const rawMode='alsa';
function connectWeb(){
 const ports=[...(midiAccess?.inputs.values()||[])].filter(p=>p.state==='connected');
 const forceRaw=hasAlsa&&(state.midi===rawMode||state.midi?.startsWith('/dev/snd/'));
 const saved=ports.find(p=>p.id===state.midi);
 const preferred=saved&&isThrough(saved)&&!explicitThrough?undefined:state.midi;
 const chosen=forceRaw?null:selectInput(ports,preferred);
 if(chosen)rawDevices=[];
 const raw=rawDevices.find(d=>d.id===state.midi)||rawDevices[0];
 const selected=chosen?.id||raw?.id||'';
 if(midiPort!==(chosen||null)||selected!==activeInput){
  connectionVersion++;
  releaseInput();
  $('midiActivity').textContent='';
  const previous=midiPort;
  midiPort=chosen||null;
  activeInput=selected;
  if(previous&&previous!==midiPort){
   previous.onmidimessage=null;
   previous.close().catch(()=>{});
  }
  if(midiPort)midiPort.onmidimessage=e=>midi(e.data);
 }
 const menu=$('midi');
 const options=ports.map(p=>new Option(p.name||'USB MIDI',p.id));
 if(!chosen)options.push(...rawDevices.map(d=>new Option(d.name,d.id)));
 if(!selected)options.unshift(new Option('No MIDI input',''));
 options.push(new Option('Auto-detect','auto'));
 if(hasAlsa)options.push(new Option('Use Linux ALSA',rawMode));
 menu.replaceChildren(...options);
 menu.value=selected;
 menu.title=selected?'MIDI input: '+menu.selectedOptions[0].text:'Connect a keyboard or choose an input';
}
$('midi').onchange=()=>{
 const choice=$('midi').value;
 explicitThrough=true;
 state.midi=choice==='auto'?undefined:choice;
 save();
 connectWeb();
};
function updateRaw({devices,events}){
 if(devices.length!==rawDevices.length||devices.some((d,i)=>d.id!==rawDevices[i].id||d.name!==rawDevices[i].name)){
  rawDevices=devices;
  connectWeb();
 }
 if(!midiPort)for(const e of events)if(e.device===activeInput)midi(e.bytes);
}
function connectMidi(){
 // A pending permission prompt or a loopback-only list must not block ALSA.
 connectWeb();
 async function requestWeb(){
  try{
   if(!navigator.requestMIDIAccess)return;
   midiAccess=await navigator.requestMIDIAccess({sysex:false});
   midiAccess.onstatechange=connectWeb;
   connectWeb();
  }catch{ /* Linux fallback stays active. */ }
 }
 async function poll(){
  const version=connectionVersion;
  try{
   if(!midiPort){
    const data=await fetch('api/midi',{cache:'no-store',signal:AbortSignal.timeout(2000)}).then(r=>r.json());
    if(!midiPort&&version===connectionVersion)updateRaw(data);
   }
  }catch{if(!midiPort&&version===connectionVersion)updateRaw({devices:[],events:[]});}
  finally{setTimeout(poll,midiPort?250:35);}
 }
 requestWeb();
 if(hasAlsa)setTimeout(poll,350);
}
window.addEventListener('blur',releaseInput);
load(state.index);
let startupGeneration=generation;
const syncLevel=setupSync(course,()=>state.complete,(target,automatic)=>{
 // A slow cloud response must not interrupt practice or manual navigation.
 if(automatic && !canAdvance(startupGeneration,generation,phase,target,state.index,$('theoryDialog').open))return;
 load(target);
 startupGeneration=generation;
 if($('courseDialog').open){$('stageSelect').value=lesson.stage;list();}
});
connectMidi();
